import { expect, type Page, test } from "@playwright/test";
import type { ChatRequest } from "../src/game";
import { stories } from "../src/stories";

const story = stories[0];
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function begin(page: Page) {
  await page.goto("/");
  await button(page, "Start game").click();
  await expect(page.getByLabel("Your reply")).toBeFocused();
}

async function send(page: Page, text: string) {
  const draft = page.getByLabel("Your reply");
  await draft.fill(text);
  await draft.press("Enter");
}

async function enableLive(page: Page) {
  await button(page, "Settings").click();
  await page.getByRole("checkbox", { name: /Use live replies/ }).check();
  await button(page, "Close").click();
  await expect(page.getByText(/5 energy per reply/)).toBeVisible();
}

test("composing, adding a line and reading earlier messages preserve a draft", async ({
  page,
}) => {
  await begin(page);
  const draft = page.getByLabel("Your reply");
  const log = page.getByRole("log");
  const opening = await log.innerText();
  await draft.fill("こんばんは");
  await draft.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  await draft.dispatchEvent("compositionstart");
  await draft.dispatchEvent("keydown", { key: "Enter" });
  await draft.dispatchEvent("compositionend");
  await draft.press("Shift+Enter");
  await page.keyboard.insertText("How are you? 💛");
  const line = "こんばんは\nHow are you? 💛";
  await expect(draft).toHaveValue(line);
  await button(page, "Earlier").press("Enter");
  await expect(log).toContainText(story.history[1]);
  await expect(draft).toHaveCount(0);
  await button(page, "Tonight").press("Enter");
  await expect(draft).toBeFocused();
  await expect(draft).toHaveValue(line);
  expect(await log.innerText()).toBe(opening);
  await button(page, "Send reply").click();
  await expect(draft).toHaveValue("");
  await expect(log).toContainText(line);
  await expect(log).toContainText(story.hint);
});

test("a late reply stays in its own chat without stealing keyboard focus", async ({
  page,
}) => {
  await begin(page);
  const draft = page.getByLabel("Your reply");
  const log = page.getByRole("log");
  await button(page, "Pippin").click();
  await send(page, "What happened to Mira?");
  await draft.fill("Pippin’s unsent draft");
  await button(page, "Mira").click();
  await draft.fill("Mira’s unsent draft");
  await expect(page.getByRole("button", { name: /^Pippin.*1/ })).toBeVisible();
  await expect(draft).toBeFocused();
  await expect(log).not.toContainText(story.pippin.witnessed);
  await page.getByRole("button", { name: /^Pippin/ }).click();
  await expect(log).toContainText(story.pippin.witnessed);
  await expect(draft).toHaveValue("Pippin’s unsent draft");
  await button(page, "Mira").click();
  await expect(draft).toHaveValue("Mira’s unsent draft");
});

test("The story service sees one ordered batch without local chat, other contacts, notes or drafts", async ({
  page,
}) => {
  const calls: ChatRequest[] = [];
  const response = "i thought you’d come.";
  let finish: () => void = () => {};
  const waiting = new Promise<void>((resolve) => {
    finish = resolve;
  });
  await page.route("**/api/play*", async (route) => {
    if (route.request().url().includes("?result="))
      return route.fulfill({ status: 404, json: {} });
    if (
      route.request().method() === "GET" ||
      route.request().postDataJSON()?.action
    )
      return route.fulfill({
        json: {
          enabled: true,
          battery: {
            energy: 100,
            available: true,
            canGenerate: true,
            canCall: true,
            retryAt: null,
          },
        },
      });
    calls.push(route.request().postDataJSON());
    if (calls.length === 1) await waiting;
    return route.fulfill({ json: { reply: response, tone: "ask" } });
  });
  await begin(page);
  await button(page, "Notes").click();
  await page.getByLabel("Private notes").fill("This stays in Notes");
  await button(page, "Messages").click();
  await button(page, "Pippin").click();
  await send(page, "What happened at the Lantern?");
  await button(page, "Mira").click();
  await send(page, "Local chat about the song");
  const log = page.getByRole("log");
  await expect(log).toContainText(story.memories.event.reaction);
  await enableLive(page);
  for (const line of ["wait", "the lamp", "was that my seat?"])
    await send(page, line);
  await expect.poll(() => calls.length).toBe(1);
  expect(calls[0]).toEqual({
    id: expect.any(String),
    contact: "mira",
    night: story.id,
    previous: [],
    mentioned: [],
    warned: false,
    move: { line: "wait\nthe lamp\nwas that my seat?", topic: "detail" },
  });
  await send(page, "one more thing");
  const draft = page.getByLabel("Your reply");
  await draft.fill("A private draft");
  finish();
  await expect.poll(() => calls.length).toBe(2);
  expect(calls[1]?.move).toEqual({ line: "one more thing" });
  expect(calls[1]?.previous).toEqual([
    { line: calls[0]?.move.line, reply: response },
  ]);
  await expect(log.getByText(response)).toHaveCount(2);
  await expect(draft).toHaveValue("A private draft");
  expect(await log.innerText()).toMatch(
    /wait.*the lamp.*was that my seat.*one more thing.*i thought/s,
  );
});

test("a failed live reply resolves once locally, keeps the new draft and pauses further calls", async ({
  page,
}) => {
  let calls = 0;
  await page.route("**/api/play*", async (route) => {
    if (route.request().url().includes("?result="))
      return route.fulfill({ status: 404, json: {} });
    if (
      route.request().method() === "GET" ||
      route.request().postDataJSON()?.action
    )
      return route.fulfill({
        json: {
          enabled: true,
          battery: {
            energy: 100,
            available: true,
            canGenerate: true,
            canCall: true,
            retryAt: null,
          },
        },
      });
    calls++;
    return route.fulfill({ status: 429 });
  });
  await begin(page);
  await enableLive(page);
  const draft = page.getByLabel("Your reply");
  await send(page, "What happened?");
  await draft.fill("I’m here to listen.");
  await expect(page.getByText(/Live replies paused/)).toBeVisible();
  await expect(page.getByText(story.hint)).toHaveCount(1);
  await expect(draft).toHaveValue("I’m here to listen.");
  await draft.press("Enter");
  await expect(page.getByRole("log")).toContainText(story.confession);
  expect(calls).toBe(1);
});

test("restoring a pending message answers locally once without restarting the request", async ({
  page,
}) => {
  let calls = 0;
  await page.route("**/api/play*", async (route) => {
    if (route.request().url().includes("?result="))
      return route.fulfill({ status: 404, json: {} });
    if (
      route.request().method() === "GET" ||
      route.request().postDataJSON()?.action
    )
      return route.fulfill({
        json: {
          enabled: true,
          battery: {
            energy: 100,
            available: true,
            canGenerate: true,
            canCall: true,
            retryAt: null,
          },
        },
      });
    calls++;
    return route.fulfill({ json: { reply: "unexpected", tone: "ask" } });
  });
  await begin(page);
  await enableLive(page);
  await send(page, "What happened?");
  await page.getByLabel("Your reply").fill("My draft");
  await page.reload();
  await button(page, "Continue").click();
  await page
    .getByRole("button", { name: /After the encore.*Autosave/ })
    .click();
  await expect(page.getByText(story.hint)).toHaveCount(1);
  await expect(page.getByLabel("Your reply")).toHaveValue("My draft");
  expect(calls).toBe(0);
});

test("search, jump to yesterday, quote and preview a photo without sending a draft", async ({
  page,
}) => {
  await begin(page);
  const draft = page.getByLabel("Your reply");
  await draft.fill("Can we talk?");
  await button(page, "Search chat").click();
  await page.getByLabel("Jump to date").selectOption("old");
  await page.getByLabel("Search messages").fill("scarf");
  const log = page.getByRole("log");
  await expect(log).toContainText(story.history[2]);
  await expect(log).not.toContainText(story.history[1]);
  await page.getByRole("button", { name: /Quote .*scarf/ }).click();
  await expect(draft).toHaveValue(`Can we talk?\n“${story.history[2]}”\n`);
  await expect(log).not.toContainText("scarf");
  await button(page, "Attach photo").click();
  await button(page, `Preview ${story.file.name}`).click();
  await expect(page.locator(".attachment")).toContainText(story.file.name);
  await button(page, "Pippin").click();
  await expect(page.locator(".attachment")).toHaveCount(0);
  await button(page, "Mira").click();
  await expect(page.locator(".attachment")).toContainText(story.file.name);
  await button(page, "Send reply").click();
  await expect(log.getByAltText(story.file.alt)).toBeVisible();
  await expect(page.locator(".attachment")).toHaveCount(0);
});
