import { createServer } from "node:http";
import { expect, test } from "@playwright/test";
import { playApi, publicCloud } from "../server/api";
import { answer, chatSchema, variation } from "../server/scenes";
import { requestFor, respond, type Turn } from "../src/game";
import { stories } from "../src/stories";

const story = stories[0];

test("the game server accepts only bounded data from the current thread", async ({
  request,
}) => {
  const response = await request.get("/api/play");
  expect(await response.json()).toMatchObject({
    enabled: true,
    battery: { energy: 100, available: true, canGenerate: true, canCall: true },
  });
  const input = { ...requestFor(story, [], "Hello"), id: "message" };
  expect(chatSchema.safeParse(input).success).toBe(true);
  for (const invalid of [
    { ...input, night: "missing" },
    { ...input, contact: "stranger" },
    { ...input, mentioned: ["unknown"] },
    { ...input, move: { line: " " } },
    { ...input, move: { line: "x".repeat(961) } },
    { ...input, move: { line: "hello", topic: "unknown" } },
    { ...input, move: { line: "hello", tone: "win" } },
    { ...input, notes: "private" },
    { ...input, draft: "unsent" },
  ])
    expect(chatSchema.safeParse(invalid).success).toBe(false);
  const other = await request.post("/api/play", {
    headers: { origin: "https://example.org" },
    data: input,
  });
  expect(other.status()).toBe(403);
});

test("only the last five consecutive live exchanges inform a reply", () => {
  const previous: Turn[] = Array.from({ length: 9 }, (_, i) => ({
    line: `line${i}`,
    tone: "ask",
    live: true,
    reply: "ok",
  }));
  const context = requestFor(story, previous, "I saw the scarf");
  expect(context.move.topic).toBe("detail");
  expect(context.previous).toHaveLength(5);
  expect(context.previous[0]?.line).toBe("line4");
  expect(JSON.stringify(context)).not.toContain(story.confession);
  const local = respond(story, previous, "I remember the lamp");
  const resumed = requestFor(story, [...previous, local], "Hi");
  expect(resumed.mentioned).toEqual([]);
  expect(resumed.previous).toEqual([]);
  expect(JSON.stringify(resumed)).not.toContain(local.line);
});

test("both friends have distinct knowledge and each variation has two local endings", () => {
  for (const base of stories) {
    const versions = [0, 1, 2].map((index) => variation(base.id, index));
    expect(new Set(versions.map((v) => v.confession)).size).toBe(3);
    for (const version of versions) {
      const night = { ...base, ...version };
      const input = {
        ...requestFor(night, [], "What happened?"),
        id: "first",
        variation: { opener: night.opener, hint: night.hint },
      };
      expect(answer(input).reply).toBe(night.hint);
      expect(answer({ ...input, contact: "pippin" }).reply).toBe(
        night.pippin.witnessed,
      );
      const listen = respond(
        night,
        [respond(night, [], "What happened?")],
        "I’m here to listen.",
      );
      expect(listen.reply).toBe(night.confession);
      const push = respond(night, [respond(night, [], "Shut up")], "Shut up");
      expect(push.reply).toContain("leaving");
    }
  }
  const followUp = { ...requestFor(story, [], "and then?"), id: "another" };
  expect(answer({ ...followUp, mentioned: ["detail"] }).reply).toContain(
    "scarf",
  );
  expect(answer({ ...followUp, mentioned: ["event"] }).reply).toContain("song");
});

test("the service charges one delivered result, supports recovery, and discards a late answer", async ({
  request,
}) => {
  const start = await request.get("/api/play");
  const headers = { origin: new URL(start.url()).origin };
  const post = async (data: object) => {
    const result = await request.post("/api/play", { data, headers });
    expect(result.status()).toBe(200);
    return result.json();
  };
  const chat = {
    ...requestFor(story, [], "What happened?"),
    id: "one",
    contact: "pippin",
  };
  const delivered = await post(chat);
  expect(delivered.reply).toBe(story.pippin.witnessed);
  expect((await request.get("/api/play?result=one")).status()).toBe(200);
  expect((await post({ action: "accept", id: "one" })).battery.energy).toBe(95);
  expect((await post(chat)).battery.energy).toBe(95);
  expect((await post({ action: "accept", id: "one" })).battery.energy).toBe(95);
  await post({ ...chat, id: "late" });
  expect((await post({ action: "cancel", id: "late" })).battery.energy).toBe(
    95,
  );
  expect((await request.get("/api/play?result=late")).status()).toBe(404);
  const rejected = await request.post("/api/play", {
    data: { action: "accept", id: "late" },
    headers,
  });
  expect(rejected.status()).toBe(409);
  const first = await post({ action: "generate", night: story.id, id: "new" });
  expect((await post({ action: "accept", id: "new" })).battery.energy).toBe(85);
  const next = await post({
    action: "generate",
    night: story.id,
    id: "another",
  });
  expect(first.variation.confession).not.toBe(next.variation.confession);
  await post({ action: "cancel", id: "another" });
  const segment = { action: "voice", session: "call", id: "talk" };
  expect((await post(segment)).battery.energy).toBe(84);
  expect((await post(segment)).battery.energy).toBe(84);
  expect((await post({ action: "end", id: "call" })).battery.energy).toBe(84);
});

test("cloud configuration excludes elevated keys and rejects malformed URLs", () => {
  const cloud = (key: string, url = "https://example.invalid") =>
    publicCloud({ SUPABASE_URL: url, SUPABASE_ANON_KEY: key });
  const jwt = (role: string) =>
    `a.${Buffer.from(JSON.stringify({ role })).toString("base64url")}.z`;
  expect(cloud(jwt("anon"))).toBeDefined();
  expect(cloud(jwt("service_role"))).toBeUndefined();
  expect(cloud("sb_secret_invalid")).toBeUndefined();
  expect(
    cloud("sb_publishable_mock", "http://example.invalid"),
  ).toBeUndefined();
  expect(
    cloud("sb_publishable_mock", "https://user@example.invalid"),
  ).toBeUndefined();
});

test("a verified account can recover guest usage and share it on another browser", async ({
  playwright,
}) => {
  const listen = async (server: ReturnType<typeof createServer>) => {
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const address = server.address();
    if (!address || typeof address === "string")
      throw new Error("Missing test address");
    return `http://127.0.0.1:${address.port}`;
  };
  const service = playApi({
    GAME_DB: ":memory:",
    SUPABASE_URL: "https://example.invalid",
    SUPABASE_ANON_KEY: "sb_publishable_mock",
  });
  const server = createServer((req, res) =>
    service.handler(req, res, () => res.end()),
  );
  const origin = await listen(server);
  const endpoint = `${origin}/api/play`;
  const guest = await playwright.request.newContext();
  const device = await playwright.request.newContext();
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (input, init) => {
      expect(input).toBe("https://example.invalid/auth/v1/user");
      return new Headers(init?.headers).get("authorization") === "Bearer player"
        ? Response.json({ id: "player" })
        : new Response(null, { status: 401 });
    };
    expect((await (await guest.get(endpoint)).json()).cloud.key).toBe(
      "sb_publishable_mock",
    );
    await guest.post(endpoint, {
      headers: { origin },
      data: { action: "voice", id: "1", session: "call" },
    });
    const headers = { authorization: "Bearer player" };
    for (const context of [guest, guest, device]) {
      const status = await context.get(endpoint, { headers });
      expect((await status.json()).battery.energy).toBe(99);
    }
    expect(
      (
        await device.get(endpoint, {
          headers: { authorization: "Bearer unknown" },
        })
      ).status(),
    ).toBe(401);
    expect((await (await device.get(endpoint)).json()).battery.energy).toBe(
      100,
    );
  } finally {
    globalThis.fetch = original;
    await guest.dispose();
    await device.dispose();
    await server[Symbol.asyncDispose]();
    service.close();
  }
});
