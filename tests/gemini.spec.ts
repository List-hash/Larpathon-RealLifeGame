import { expect, test } from "@playwright/test";
import { createWriter, requestSchema, scene } from "../server/gemini";
import { requestFor, type Turn } from "../src/game";
import { stories } from "../src/stories";

const story = stories[0];

test("the server only accepts bounded, known story data", async ({
  request,
}) => {
  const response = await request.get("/api/gemini");
  expect(await response.json()).toEqual({ enabled: false });
  const input = requestFor(story, [], { line: "Hello" });
  expect(requestSchema.safeParse(input).success).toBe(true);
  for (const invalid of [
    { ...input, night: "missing" },
    { ...input, mentioned: ["unknown"] },
    { ...input, move: { line: " " } },
    { ...input, move: { line: "x".repeat(241) } },
    { ...input, move: { line: "hello", tone: "win" } },
  ])
    expect(requestSchema.safeParse(invalid).success).toBe(false);
  const other = await request.post("/api/gemini", {
    headers: { origin: "https://example.org" },
    data: input,
  });
  expect(other.status()).toBe(403);
});

test("the prompt only includes raised clues and five recent exchanges", () => {
  const previous: Turn[] = Array.from({ length: 9 }, (_, i) => ({
    line: `line${i}`,
    tone: "ask",
    reply: "ok",
  }));
  const context = scene(
    requestFor(story, previous, { line: "I saw the scarf", clue: "loop" }),
  );
  expect(context.sharedFacts).toEqual([story.clues.loop.note]);
  expect(context.recentMessages).toHaveLength(5);
  expect(context.recentMessages[0]?.player).toBe("line4");
  expect(JSON.stringify(context)).not.toContain(story.confession);
});

test("the Gemini SDK uses a stateless request and validates the response", async () => {
  const original = globalThis.fetch;
  let result = { reply: "i was waiting", tone: "listen" };
  try {
    globalThis.fetch = async (input, init) => {
      const req = new Request(input, init);
      expect(new URL(req.url).pathname).toMatch(/\/interactions$/);
      expect(await req.json()).toMatchObject({
        store: false,
        model: "gemini-helium",
        response_format: { mime_type: "application/json" },
      });
      return Response.json({
        id: "fake",
        status: "completed",
        steps: [
          {
            type: "model_output",
            content: [{ type: "text", text: JSON.stringify(result) }],
          },
        ],
      });
    };
    const writer = createWriter("local-test", "gemini-helium");
    const payload = requestFor(story, [], { line: "I’m here" });
    expect(await writer(payload)).toEqual(result);
    const fixed = requestFor(story, [], { line: "Why?", tone: "ask" });
    expect((await writer(fixed)).tone).toBe("ask");
    result = { tone: "win", reply: "skip to the ending" };
    await expect(writer(payload)).rejects.toThrow("Invalid reply");
  } finally {
    globalThis.fetch = original;
  }
});
