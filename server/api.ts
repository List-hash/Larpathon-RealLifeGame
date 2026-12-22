import { randomInt, randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import type { Connect } from "vite";
import type { LiveIssue, ServiceStatus } from "../src/energy.ts";
import { BatteryBook, deliveryWindow, limits, tokens } from "./battery.ts";
import {
  createWriter,
  geminiFailure,
  scene,
  type Usage,
  type Writer,
} from "./gemini.ts";
import {
  actionSchema,
  answer,
  identifier,
  type Request,
  variation,
} from "./scenes.ts";

type Cloud = NonNullable<ServiceStatus["cloud"]>;

export function publicCloud(env: Record<string, string>): Cloud | undefined {
  const key = env.SUPABASE_ANON_KEY?.trim();
  if (!key || !env.SUPABASE_URL) return;
  try {
    const url = new URL(env.SUPABASE_URL);
    if (
      url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(url.hostname)
      )
    )
      return;
    if (
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      return;
    if (!/^sb_publishable_[\w-]+$/.test(key)) {
      // Allow legacy anonymous JWTs only. Never forward a privileged key.
      const [, payload, signature, extra] = key.split(".");
      if (
        !payload ||
        !signature ||
        extra !== undefined ||
        JSON.parse(Buffer.from(payload, "base64url").toString()).role !== "anon"
      )
        return;
    }
    return { url: url.origin, key };
  } catch {
    return;
  }
}

async function identity(cloud: Cloud | undefined, authorization: string) {
  if (!cloud || !/^Bearer [\w.-]+$/.test(authorization)) return;
  const response = await fetch(`${cloud.url}/auth/v1/user`, {
    headers: { apikey: cloud.key, authorization },
    signal: AbortSignal.timeout(5_000),
    redirect: "error",
  });
  if (!response.ok) return;
  const user = await response.json();
  if (typeof user?.id === "string" && user.id.length)
    return `account:${user.id}`;
}

function configuredWriter(env: Record<string, string>) {
  const key = env.GEMINI_API_KEY?.trim();
  if (key) return createWriter(key);
}

export function playApi(
  env: Record<string, string>,
  writer: Writer | undefined = configuredWriter(env),
) {
  let retryAfter = 0;
  let cooldown: LiveIssue = "quota";
  const primary = env.GEMINI_MODEL?.trim() || "gemini-3.1-flash-lite";
  const backup = env.GEMINI_FALLBACK_MODEL?.trim() || primary;
  let primaryBusyUntil = 0;

  async function writeChat(
    write: Writer,
    request: Request,
    canRetry: () => boolean,
  ) {
    const timeout = 13_000;
    const deadline = Date.now() + timeout;
    const model = Date.now() < primaryBusyUntil ? backup : primary;
    try {
      return await write(request, { model, timeout });
    } catch (error) {
      const failure = geminiFailure(error);
      if (
        model === primary &&
        (failure.issue === "busy" || failure.issue === "timeout")
      )
        primaryBusyUntil = Date.now() + 60_000;
      // Retry only an explicit rejection. A timeout may already have run.
      const delay = Math.max(500, failure.delay ?? 0);
      if (failure.issue !== "busy" || Date.now() + delay + 2000 > deadline)
        throw error;
      await wait(delay);
      if (Date.now() < retryAfter || Date.now() >= deadline || !canRetry())
        throw error;
      return write(request, {
        model: backup,
        timeout: Math.max(1, deadline - Date.now()),
      });
    }
  }

  const cloud = publicCloud(env);
  let book: BatteryBook | undefined;
  function storage() {
    if (!book) {
      const inMemory = env.GAME_DB === ":memory:";
      if (!inMemory) mkdirSync(".its-fine", { recursive: true });
      book = new BatteryBook(
        inMemory ? ":memory:" : ".its-fine/battery.sqlite",
        limits(env),
      );
    }
    return book;
  }

  // Temporary delivery receipts contain only the engine's response. After a
  // restart or expiration, pending turns can still finish with free dialogue.
  const ready = new Map<string, { until: number; result: object }>();
  const rotations = new Map<string, number>();
  const handler: Connect.NextHandleFunction = async (req, res, next) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname !== "/api/play") return next();
    function send(code: number, data: object = {}) {
      res.writeHead(code, {
        "Content-Type": "application/json",
        "Cache-Control": "private, no-store",
      });
      res.end(JSON.stringify(data));
    }
    const { origin, host, authorization, cookie } = req.headers;
    if (req.method !== "GET" && req.method !== "POST") return send(405);
    if (
      (origin || req.method === "POST") &&
      origin !== `http://${host}` &&
      origin !== `https://${host}`
    )
      return send(403);
    let body: unknown;
    if (req.method === "POST") {
      if (req.headers["content-type"]?.split(";")[0] !== "application/json")
        return send(415);
      let text = "";
      try {
        req.setEncoding("utf8");
        for await (const chunk of req) {
          text += chunk;
          if (text.length > 12_288) return send(413);
        }
        body = JSON.parse(text);
      } catch {
        return send(400);
      }
    }
    try {
      const ledger = storage();
      const existing = cookie?.match(
        /(?:^|;\s*)its_fine=([a-f0-9-]{36})(?:;|$)/,
      )?.[1];
      const guest = existing ?? randomUUID();
      let owner = `guest:${guest}`;
      if (authorization) {
        const account = await identity(cloud, authorization);
        if (!account) return send(401);
        if (existing) ledger.mergeGuest(owner, account);
        owner = account;
      } else if (!existing) {
        res.setHeader(
          "Set-Cookie",
          `its_fine=${guest}; HttpOnly; Path=/api/play; SameSite=Strict; Max-Age=31536000`,
        );
      }
      const reply = (code: number, result: object = {}) => {
        const battery = ledger.status(owner);
        if (retryAfter > Date.now()) {
          battery.available = false;
          battery.retryAt = Math.max(retryAfter, battery.retryAt ?? 0);
        }
        send(code, {
          enabled: true,
          gemini: !!writer,
          battery,
          issue: retryAfter > Date.now() ? cooldown : undefined,
          ...result,
        });
      };
      const now = Date.now();
      for (const [key, value] of ready)
        if (value.until <= now) ready.delete(key);
      if (req.method === "GET") {
        const lookup = url.searchParams.get("result");
        if (lookup === null) return reply(200, { cloud });
        if (!identifier.safeParse(lookup).success) return send(400);
        const found = ready.get(`${owner}:${lookup}`);
        return found ? reply(200, found.result) : reply(404);
      }
      const parsed = actionSchema.safeParse(body);
      if (!parsed.success) return send(400);
      const request = parsed.data;
      const { id } = request;
      const key = `${owner}:${id}`;
      if ("action" in request && request.action !== "generate") {
        if (request.action === "voice") {
          const state = ledger.reserve(owner, id, "voice", 64, request.session);
          return reply(state === "started" || state === "paid" ? 200 : 429);
        }
        const settled = ledger.settle(owner, id, request.action);
        if (settled && request.action === "cancel") ready.delete(key);
        return reply(settled ? 200 : 409);
      }

      const cached = ready.get(key);
      if (cached) return reply(200, cached.result);
      const kind = "action" in request ? "generate" : "chat";
      if (kind === "chat" && now < retryAfter) return reply(429);
      // Include the instructions, schema and reply allowance until actual usage arrives.
      const input =
        "action" in request
          ? 512
          : writer
            ? 1024 +
              Math.ceil(Buffer.byteLength(JSON.stringify(scene(request))) / 2)
            : tokens(JSON.stringify(request));
      const state = ledger.reserve(owner, id, kind, input);
      if (state === "blocked")
        return reply(429, kind === "chat" ? { issue: "capacity" } : {});
      if (state !== "started") return reply(409);
      try {
        let result: object;
        let usage: Usage | undefined;
        if ("action" in request) {
          const group = `${owner}:${request.night}`;
          const index = rotations.get(group) ?? randomInt(3);
          result = { variation: variation(request.night, index) };
          rotations.set(group, index + 1);
        } else if (writer) {
          const generated = await writeChat(
            writer,
            request,
            () => !res.destroyed && ledger.retryChat(owner, id),
          );
          result = generated.message;
          usage = generated.usage;
        } else {
          const { tone, reply } = answer(request);
          result = { tone, reply };
        }
        const deliverable = ledger.finish(
          owner,
          id,
          usage?.output ?? tokens(JSON.stringify(result)),
          usage?.input,
        );
        if (!deliverable) return reply(409);
        ready.set(key, { until: now + deliveryWindow, result });
        return reply(200, result);
      } catch (error) {
        let issue: LiveIssue | undefined;
        if (writer && kind === "chat") {
          const failure = geminiFailure(error);
          issue = failure.issue;
          if (issue === "quota" || (issue === "busy" && failure.delay)) {
            const until = Date.now() + (failure.delay ?? 60_000);
            if (until > retryAfter) {
              retryAfter = until;
              cooldown = issue;
            }
          }
        }
        ledger.finish(owner, id, 0);
        ledger.settle(owner, id, "cancel");
        ready.delete(key);
        return reply(issue === "quota" ? 429 : 503, { issue });
      }
    } catch {
      // Fail closed. The client retains its last balance and local dialogue.
      return send(503);
    }
  };
  return { handler, close: () => book?.close() };
}
