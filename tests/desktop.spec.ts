import { expect, type Page, test } from "@playwright/test";
import { stories } from "../src/stories";

function button(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}

async function start(page: Page) {
  await page.goto("/");
  await button(page, "Start game").click();
  await expect(page.getByLabel("Your reply")).toBeFocused();
}

async function send(page: Page, line: string) {
  const field = page.getByLabel("Your reply");
  await field.fill(line);
  await field.press("Enter");
  await expect(page.getByRole("log")).toContainText(line);
}

test("push past a boundary, replay, open up by conversation alone, then start the next night", async ({
  page,
}) => {
  await start(page);
  const log = page.getByRole("log");
  const portrait = page.locator(".contact .portrait");
  await expect(portrait).toHaveAttribute("data-mood", "worried");
  await send(page, "Just tell me!");
  await expect(log).toContainText("please don’t push");
  await expect(portrait).toHaveAttribute("data-mood", "upset");
  await send(page, "Whatever.");
  await expect(
    page.getByRole("heading", { name: "Mira left the chat" }),
  ).toBeVisible();
  await expect(page.getByLabel("Your reply")).toHaveCount(0);
  await button(page, "Earlier").press("Enter");
  await expect(log).toContainText(stories[0].history[1]);
  await button(page, "Tonight").press("Enter");
  await button(page, "Replay").press("Enter");
  await expect(log).not.toContainText("Whatever.");
  await expect(portrait).toHaveAttribute("data-mood", "worried");
  await send(page, "What happened?");
  await expect(log).toContainText(stories[0].hint);
  await send(page, "I’m here to listen.");
  await expect(log).toContainText(stories[0].confession);
  await expect(
    page.getByRole("heading", { name: "Mira opened up" }),
  ).toBeVisible();
  await expect(portrait).toHaveAttribute("data-mood", "happy");
  await button(page, "Next night").press("Enter");
  await expect(button(page, "Night 02")).toBeVisible();
  await expect(log).toContainText(stories[1]?.opener ?? "");
  await expect(log).not.toContainText(stories[0].confession);
  await button(page, "Night 02").click();
  await button(page, "Back to title").click();
  await expect(button(page, "Start game")).toBeFocused();
});

test("starting fresh rotates prepared nights and keeps separate progress", async ({
  page,
}) => {
  await page.goto("/");
  for (const story of [...stories, stories[0]]) {
    await button(page, "Start game").click();
    await expect(page.getByRole("log")).toContainText(story.opener);
    await button(page, "Start").click();
    await button(page, "Save & Quit").click();
  }
  await button(page, "Continue").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: /Autosave/ })).toHaveCount(
    stories.length + 1,
  );
  await expect(dialog.getByRole("button", { name: /Manual/ })).toHaveCount(
    stories.length + 1,
  );
});

test.describe("portrait desktop", () => {
  test.use({ viewport: { width: 360, height: 690 }, hasTouch: true });
  for (const [i, story] of stories.entries()) {
    test(`${story.name} can be solved using Pippin, a picture, or earlier chat on touch`, async ({
      page,
    }) => {
      await start(page);
      await button(page, "Night 01").tap();
      await page.getByRole("button", { name: new RegExp(story.name) }).tap();
      await button(page, "Pippin").tap();
      await expect(page.locator(".contact .pippin")).toBeVisible();
      const draft = page.getByLabel("Your reply");
      await draft.fill("What did you see?");
      await button(page, "Send reply").tap();
      await expect(page.getByRole("log")).toContainText(story.pippin.witnessed);
      await button(page, "Files").tap();
      await button(page, story.file.name).tap();
      await expect(page.getByAltText(story.file.alt)).toBeVisible();
      await button(page, "Loop").tap();
      await button(page, "View 1 comment").tap();
      await expect(page.getByText(story.post.comment)).toBeVisible();
      await button(page, "Messages").tap();
      await button(page, "Mira").tap();
      await button(page, "Earlier").tap();
      await expect(page.getByRole("log")).toContainText(story.history[2]);
      await button(page, "Tonight").tap();
      await expect(page.getByRole("log")).not.toContainText(
        story.pippin.witnessed,
      );
      const messages = [
        "I’m sorry I missed your set.",
        "I'm sorry I posted your demo.",
        "I'm sorry about your missing credit.",
        "I’m sorry I cut out the blurry one.",
      ];
      await draft.fill(messages[i] ?? "");
      await button(page, "Send reply").tap();
      await expect(page.getByText("Mira opened up")).toBeVisible();
      await expect(page.getByRole("log")).toContainText(story.confession);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(360);
    });
  }
});
