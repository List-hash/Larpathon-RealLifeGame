import { expect, type Page, test } from "@playwright/test";
import { stories } from "../src/stories";

function button(page: Page, name: string | RegExp) {
  return page.getByRole("button", { name, exact: typeof name === "string" });
}
async function start(page: Page) {
  await page.goto("/");
  await button(page, "Start game").click();
  await expect(page.getByRole("log")).toContainText("it’s fine.");
}

test("an old promise, a second look at the photo, and a considerate reply", async ({
  page,
}) => {
  const story = stories[0];
  await start(page);
  await expect(button(page, "Write your own")).toHaveCount(0);
  await button(page, "Earlier").press("Enter");
  await expect(page.getByText(story.history[1])).toBeVisible();
  await button(page, "Tonight").press("Enter");
  await expect(button(page, /Did something happen/)).toBeEnabled();
  await button(page, "Earlier").press("Enter");
  await button(page, "Save clue").press("Enter");
  await button(page, "Files").click();
  await button(page, story.file.sidecar).click();
  await expect(page.getByText(story.file.memo)).toBeVisible();
  await button(page, "Back to folder").click();
  await button(page, story.file.name).click();
  await button(page, "Inspect Microphone").click();
  await expect(button(page, "Save clue")).toHaveCount(0);
  await button(page, "Inspect Pink scarf").click();
  await button(page, "Save clue").click();
  await expect(button(page, story.clues.files.line)).toBeVisible();
  await button(page, "Loop").click();
  await button(page, "View 1 comment").click();
  await button(page, "Save clue").click();
  await button(page, "3/3 clues").click();
  await page
    .locator(".note")
    .filter({ hasText: story.clues.history.title })
    .getByRole("button")
    .click();
  await button(page, story.clues.history.line).dblclick();
  await expect(page.getByRole("log")).toContainText(
    story.clues.history.reaction,
  );
  await expect(page.getByText(story.clues.history.line)).toHaveCount(1);
  await button(page, story.apology).press("Enter");
  await expect(button(page, /I’d like to hear/)).toBeEnabled();
  await button(page, /I’d like to hear/).press("Enter");
  await expect(page.getByText("Mira opened up")).toBeVisible();
  await expect(page.getByRole("log")).toContainText(story.confession);
  await expect(page.getByText("Choose a reply")).toHaveCount(0);
  await button(page, "Next night").click();
  await expect(button(page, "Night 02")).toBeVisible();
  await expect(button(page, "0/3 clues")).toBeVisible();
});

test("pressure twice ends the conversation and replay clears it", async ({
  page,
}) => {
  await start(page);
  await button(page, /Can’t you/).click();
  await expect(page.getByRole("log")).toContainText("please don’t push");
  await button(page, /Whatever/).click();
  await expect(page.getByText("Mira left the chat")).toBeVisible();
  await button(page, "Replay").click();
  await expect(page.getByRole("log")).not.toContainText("goodnight");
  await expect(button(page, /Can’t you/)).toBeEnabled();
  await button(page, "Night 01").click();
  await button(page, "Back to title").click();
  await expect(button(page, "Start game")).toBeFocused();
});

test.describe("portrait desktop", () => {
  test.use({ viewport: { width: 360, height: 690 }, hasTouch: true });
  for (const story of stories.slice(1)) {
    test(`${story.name} can be solved from a photo by touch`, async ({
      page,
    }) => {
      await start(page);
      await button(page, "Night 01").tap();
      await button(page, new RegExp(story.name)).tap();
      await button(page, "Files").tap();
      await button(page, story.file.name).tap();
      const detail = story.file.spots.find((spot) => !spot.description);
      await button(page, `Inspect ${detail?.name}`).tap();
      await button(page, "Save clue").tap();
      await button(page, story.clues.files.line).tap();
      await button(page, /I’d like to hear/).tap();
      await button(page, story.apology).tap();
      await expect(page.getByText("Mira opened up")).toBeVisible();
      await expect(page.getByRole("log")).toContainText(story.confession);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(360);
    });
  }
});

test("typed replies use the saved clue and keep their draft after a provider failure", async ({
  page,
}) => {
  const calls: unknown[] = [];
  await page.route("**/api/gemini", async (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: { enabled: true } });
    calls.push(route.request().postDataJSON());
    if (calls.length === 1) return route.fulfill({ status: 502 });
    return route.fulfill({
      json: { reply: "i thought you’d come.", tone: "listen" },
    });
  });
  await start(page);
  await button(page, "Earlier").click();
  await button(page, "Save clue").click();
  await button(page, "Write your own").click();
  const input = page.getByLabel("Your reply");
  const line = "You saved me a seat. Can I listen?";
  await input.fill(line);
  await button(page, "Send reply").click();
  await expect(page.getByRole("status")).toContainText("Your draft");
  await expect(input).toHaveValue(line);
  await expect(page.getByRole("log")).not.toContainText(line);
  await button(page, "Send reply").click();
  await expect(page.getByRole("log")).toContainText("i thought you’d come.");
  expect(calls[1]).toEqual({
    night: "encore",
    move: { line, clue: "history" },
    previous: [],
    mentioned: [],
    pressure: 0,
  });
  await button(page, stories[0].apology).click();
  await expect(page.getByText("Mira opened up")).toBeVisible();
  expect(calls).toHaveLength(2);
});
