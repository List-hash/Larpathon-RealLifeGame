import { createServer } from "node:http";
import { expect, type Page, test } from "@playwright/test";
import { playApi } from "../server/api";
import { geminiFailure, scene, type Writer } from "../server/gemini";
import type { Request } from "../server/scenes";
import { contacts, friend, handles } from "../src/friends";
import { requestFor } from "../src/game";
import { stories } from "../src/stories";

test("Gemini only gets the current friend's perspective and the current night", () => {
  for (const story of stories) {
    for (const name of contacts) {
      const payload = scene({
        ...requestFor(story, [], "What happened?"),
        id: "id",
        contact: handles[name],
      });
      expect(payload.name).toBe(name);
      const text = JSON.stringify(payload);
      expect(text).not.toContain(story.confession);
      for (const witness of ["Pippin", "June", "Sol"] as const) {
        expect(text.includes(friend(story, witness).witnessed)).toBe(
          name === witness,
        );
      }
    }
  }
});

async function withGemini(
  page: Page,
  writer: Writer,
  run: () => Promise<void>,
) {
  const service = playApi(
    {
      GAME_DB: ":memory:",
      GEMINI_MODEL: "primary",
      GEMINI_FALLBACK_MODEL: "backup",
    },
    writer,
  );
  const server = createServer((req, res) =>
    service.handler(req, res, () => res.end()),
  );
  try {
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    const address = server.address();
    if (!address || typeof address === "string")
      throw new Error("Test server unavailable");
    const origin = `http://127.0.0.1:${address.port}`;
    await page.route("**/api/play*", async (route) => {
      const req = route.request();
      const response = await page.request.fetch(`${origin}/api/play`, {
        method: req.method(),
        headers: { origin },
        data: req.method() === "POST" ? req.postDataJSON() : undefined,
      });
      await route.fulfill({ response });
    });
    await run();
  } finally {
    await page.unrouteAll({ behavior: "wait" });
    await server[Symbol.asyncDispose]();
    service.close();
  }
}

test("a temporary Gemini rejection retries once within the same turn and costs five energy", async ({
  page,
}) => {
  const attempts: string[] = [];
  const models: string[] = [];
  let budget = 0;
  await withGemini(
    page,
    async (request, { model, timeout }) => {
      attempts.push(request.id);
      models.push(model);
      if (attempts.length === 1)
        throw Object.assign(new Error(), { status: 503 });
      budget = timeout;
      return { message: { tone: "ask", reply: "I kept checking the door." } };
    },
    async () => {
      await page.goto("/");
      const battery = page.getByRole("button", { name: /Social Battery/ });
      await expect(battery).toHaveAccessibleName(/Live replies on/);
      await page.getByRole("button", { name: "Start game" }).click();
      await page.getByLabel("Your reply").fill("worry abt what bro");
      await page.getByLabel("Your reply").press("Enter");
      await expect(
        page.getByRole("log").getByText("I kept checking the door."),
      ).toHaveCount(1);
      await expect(battery).toHaveAccessibleName(/95\/100 .*Live replies on/);
      expect(attempts).toHaveLength(2);
      expect(models).toEqual(["primary", "backup"]);
      expect(new Set(attempts).size).toBe(1);
      expect(budget).toBeGreaterThan(0);
      expect(budget).toBeLessThan(13000);
    },
  );
});

test("a timeout leaves the original message local and uses the backup on resume", async ({
  page,
}) => {
  const attempts: string[] = [];
  await withGemini(
    page,
    async (request, { model }) => {
      attempts.push(`${model} ${request.move.line}`);
      if (model === "primary")
        throw Object.assign(new Error(), { status: 504 });
      return { message: { tone: "ask", reply: "Right by the door." } };
    },
    async () => {
      await page.goto("/");
      const battery = page.getByRole("button", { name: /Social Battery/ });
      await expect(battery).toHaveAccessibleName(/Live replies on/);
      await page.getByRole("button", { name: "Start game" }).click();
      const draft = page.getByLabel("Your reply");
      await draft.fill("What happened?");
      await draft.press("Enter");
      await expect(page.getByText(/Gemini timed out/)).toBeVisible();
      await expect(battery).toHaveAccessibleName(/100\/100/);
      await page.getByRole("button", { name: /Resume Gemini/ }).click();
      await draft.fill("Where?");
      await draft.press("Enter");
      await expect(page.getByRole("log")).toContainText("Right by the door.");
      expect(attempts).toEqual(["primary What happened?", "backup Where?"]);
      await expect(battery).toHaveAccessibleName(/95\/100/);
    },
  );
});

test("a rejected key pauses chat without leaking details and resume sends only new messages", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const calls: Request[] = [];
  await withGemini(
    page,
    async (request) => {
      calls.push(request);
      if (calls.length === 1)
        throw Object.assign(
          new Error("API key not valid. Private provider details"),
          { status: 400 },
        );
      return { message: { tone: "ask", reply: "Yeah, I saw the light." } };
    },
    async () => {
      await page.goto("/");
      const battery = page.getByRole("button", { name: /Social Battery/ });
      await expect(battery).toHaveAccessibleName(/Live replies on/);
      await page.getByRole("button", { name: "Start game" }).click();
      const draft = page.getByLabel("Your reply");
      await draft.fill("worry abt what bro");
      const response = page.waitForResponse(
        (r) => r.status() === 503 && r.url().endsWith("/api/play"),
      );
      await draft.press("Enter");
      await draft.fill("Did you see the light?");
      expect(await (await response).text()).not.toContain(
        "Private provider details",
      );
      await expect(page.getByText(/Gemini rejected the API key/)).toBeVisible();
      await expect(page.getByRole("log")).toContainText(stories[0].hint);
      await expect(battery).toHaveAccessibleName(/100\/100/);
      const resume = page.getByRole("button", { name: /Resume Gemini/ });
      await expect(resume).toBeInViewport({ ratio: 1 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(320);
      await resume.press("Enter");
      await expect(draft).toBeFocused();
      await expect(draft).toHaveValue("Did you see the light?");
      expect(calls).toHaveLength(1);
      await draft.press("Enter");
      await expect(page.getByRole("log")).toContainText(
        "Yeah, I saw the light.",
      );
      await expect(battery).toHaveAccessibleName(/95\/100 .*Live replies on/);
      expect(calls).toHaveLength(2);
      expect(calls[1]).toMatchObject({
        previous: [],
        move: { line: "Did you see the light?" },
      });
    },
  );
});

test("Gemini distinguishes retry delays, access, model and timeout failures", () => {
  expect(
    geminiFailure({
      status: 429,
      headers: new Headers({ "retry-after": "19" }),
    }),
  ).toEqual({ issue: "quota", delay: 19000 });
  expect(
    geminiFailure({
      status: 429,
      error: { error: { details: [{ retryDelay: "47.5s" }] } },
    }),
  ).toEqual({ issue: "quota", delay: 47500 });
  expect(geminiFailure({ status: 403 }).issue).toBe("access");
  expect(geminiFailure({ status: 404 }).issue).toBe("model");
  expect(
    geminiFailure(
      Object.assign(new Error(), { name: "APIConnectionTimeoutError" }),
    ).issue,
  ).toBe("timeout");
});

test("Gemini starts on, charges once per batch and releases the hold on failure", async ({
  page,
}) => {
  const calls: Request[] = [];
  await withGemini(
    page,
    async (request) => {
      calls.push(request);
      if (calls.length > 1)
        throw Object.assign(new Error("provider details"), { status: 429 });
      return {
        message: {
          tone: "ask",
          reply: "One light on. Right by the front door.",
        },
        usage: { input: 460, output: 27 },
      };
    },
    async () => {
      const button = (name: string) =>
        page.getByRole("button", { name, exact: true });
      const battery = page.getByRole("button", { name: /Social Battery/ });
      await page.goto("/");
      await expect(battery).toHaveAccessibleName(/100\/100 .*Live replies on/);
      await button("Start game").click();
      await expect(page.getByText(/Gemini .*5 energy per reply/)).toBeVisible();
      await button("June").click();
      const draft = page.getByLabel("Your reply");
      for (const part of ["hey", "the lamp?"]) {
        await draft.fill(part);
        await draft.press("Enter");
      }
      await expect(page.getByRole("log")).toContainText("One light on.");
      await expect(battery).toHaveAccessibleName(/95\/100/);
      expect(calls).toHaveLength(1);
      expect(calls[0]).toMatchObject({
        contact: "june",
        move: { line: "hey\nthe lamp?" },
      });
      await button("Sol").click();
      await draft.fill("What happened?");
      await draft.press("Enter");
      await expect(page.getByRole("log")).toContainText(
        friend(stories[0], "Sol").witnessed,
      );
      await expect(battery).toHaveAccessibleName(/95\/100 .*unavailable/);
      await expect(
        page.getByText(/Live replies paused.*Gemini usage limit/),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: /Resume Gemini/ }),
      ).toHaveCount(0);
      expect(calls).toHaveLength(2);
      expect(calls[1]?.previous).toEqual([]);
      await expect(page.locator("body")).not.toContainText("provider details");
    },
  );
});

test("a player can stay in free chat after a page reload", async ({ page }) => {
  await page.route("**/api/play*", (route) =>
    route.fulfill({
      json: {
        enabled: true,
        gemini: true,
        battery: {
          energy: 100,
          available: true,
          canGenerate: true,
          canCall: true,
          retryAt: null,
        },
      },
    }),
  );
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Settings").click();
  await page.getByLabel("Use live replies for all friends").uncheck();
  await button("Close").click();
  await page.reload();
  await button("Start game").click();
  await expect(page.getByText(/Free chat/)).toBeVisible();
  await button("Settings").click();
  await expect(
    page.getByLabel("Use live replies for all friends"),
  ).not.toBeChecked();
});

test("upgrading a save never sends older built-in dialogue to Gemini", () => {
  const history = [
    {
      line: "old story server",
      reply: "old reply",
      live: true,
      tone: "ask" as const,
    },
    {
      line: "new question",
      reply: "new reply",
      live: true,
      gemini: true,
      tone: "ask" as const,
    },
  ];
  expect(requestFor(stories[0], history, "today", true).previous).toEqual([
    { line: "new question", reply: "new reply" },
  ]);
});
