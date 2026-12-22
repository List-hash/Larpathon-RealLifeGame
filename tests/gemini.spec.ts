import { createServer } from "node:http";
import { expect, test } from "@playwright/test";
import { playApi } from "../server/api";
import { scene } from "../server/gemini";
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

test("Gemini starts on, charges once per batch and releases the hold on failure", async ({
  page,
}) => {
  const calls: Request[] = [];
  const service = playApi({ GAME_DB: ":memory:" }, async (request) => {
    calls.push(request);
    if (calls.length > 1)
      throw Object.assign(new Error("provider details"), { status: 429 });
    return {
      message: { tone: "ask", reply: "One light on. Right by the front door." },
      usage: { input: 460, output: 27 },
    };
  });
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
    await expect(page.getByText(/Live replies paused/)).toBeVisible();
    expect(calls).toHaveLength(2);
    expect(calls[1]?.previous).toEqual([]);
    await expect(page.locator("body")).not.toContainText("provider details");
  } finally {
    await page.unrouteAll({ behavior: "wait" });
    await server[Symbol.asyncDispose]();
    service.close();
  }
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
