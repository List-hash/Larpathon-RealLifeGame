import { expect, type Page, test } from "@playwright/test";
import { stories } from "../src/stories";

function button(page: Page, name: string | RegExp) {
  return page.getByRole("button", { name, exact: typeof name === "string" });
}

async function start(page: Page) {
  await page.goto("/");
  await button(page, "Start game").click();
  await expect(page.getByLabel("Your reply")).toBeFocused();
}

async function startAction(page: Page, action: string) {
  await button(page, "Start").click();
  await button(page, action).click();
}

async function continueGame(page: Page) {
  await button(page, "Continue").click();
  return page.getByRole("dialog", { name: "Continue" });
}

async function returnToTitle(page: Page, night: string) {
  await button(page, night).click();
  await button(page, "Back to title").click();
}

test("manual checkpoints and autosaves restore distinct conversations and desktops", async ({
  page,
}) => {
  const [story, nextStory] = stories;
  if (!nextStory) throw new Error("Expected a second playable night");
  const draft = page.getByLabel("Your reply");
  const messages = page.getByRole("region", { name: "Messages" });
  const files = page.getByRole("region", { name: "Files" });
  const notes = page.getByLabel("Private notes");
  await start(page);
  await button(page, "Pippin").click();
  await draft.fill("Did you stay after the show?");
  await button(page, "Mira").click();
  await draft.fill("I missed your signal.");
  await startAction(page, "Save Game");
  await expect(page.getByText("Saved on this device")).toBeVisible();

  await draft.fill("Can I ask you something first?");
  await button(page, "Messages window menu").click();
  await button(page, "Snap left").click();
  await button(page, "Loop").press("Enter");
  await button(page, "View 1 comment").click();
  await button(page, "Close Loop").click();
  await button(page, "Notes").click();
  await notes.fill("Private thought\nAsk before changing the post.");
  await button(page, "Word wrap").click();
  await button(page, "Minimize Notes").click();
  await button(page, "Files").click();
  await button(page, story.file.name).click();
  await button(page, "Files window menu").click();
  await button(page, "Snap right").click();
  await button(page, "Zoom in").click();
  const savedMessages = await messages.boundingBox();
  const savedFiles = await files.boundingBox();

  await page.reload();
  const saves = await continueGame(page);
  await expect(saves.getByRole("button", { name: /Autosave/ })).toHaveCount(1);
  await expect(saves.getByRole("button", { name: /Manual/ })).toHaveCount(1);
  await expect(
    saves
      .getByRole("button")
      .filter({ hasText: /Autosave|Manual/ })
      .first(),
  ).toContainText("Autosave");
  await saves.getByRole("button", { name: /Autosave/ }).click();
  await expect(button(page, "Files")).toHaveAttribute("aria-pressed", "true");
  await expect(messages).toBeVisible();
  await expect(files).toBeVisible();
  expect(await messages.boundingBox()).toEqual(savedMessages);
  expect(await files.boundingBox()).toEqual(savedFiles);
  await expect(files.getByAltText(story.file.alt)).toBeVisible();
  await expect(page.getByLabel("Zoom", { exact: true })).toHaveText("150%");
  await expect(notes).toBeHidden();
  await expect(button(page, "Notes")).toHaveAttribute("data-open", "true");
  await button(page, "Notes").click();
  await expect(notes).toHaveValue(
    "Private thought\nAsk before changing the post.",
  );
  await expect(notes).toHaveAttribute("wrap", "off");
  await button(page, "Loop").click();
  await expect(page.getByText(story.post.comment)).toBeVisible();
  await button(page, "Messages").click();
  await expect(draft).toHaveValue("Can I ask you something first?");
  await expect(page.getByRole("log")).not.toContainText(
    "Can I ask you something first?",
  );
  await button(page, "Pippin").click();
  await expect(draft).toHaveValue("Did you stay after the show?");
  await expect(page.getByRole("log")).not.toContainText(
    "Did you stay after the show?",
  );

  await button(page, "Night 01").click();
  await button(page, new RegExp(nextStory.name)).click();
  await expect(page.getByRole("log")).toContainText(nextStory.opener);
  await returnToTitle(page, "Night 02");
  await continueGame(page);
  await expect(saves.getByRole("button", { name: /Autosave/ })).toHaveCount(2);
  await saves.getByRole("button", { name: /Manual/ }).click();
  await expect(page.getByRole("log")).toContainText(story.opener);
  await expect(draft).toHaveValue("I missed your signal.");
  await expect(files).toBeHidden();
  await expect(button(page, "Notes")).toHaveAttribute("data-open", "false");
});

test("an interrupted live reply becomes one unread local reply and keeps the draft", async ({
  page,
}) => {
  let requests = 0;
  let finishRequest = () => {};
  const release = new Promise<void>((resolve) => {
    finishRequest = resolve;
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
    requests++;
    await release;
    await route
      .fulfill({ json: { reply: "late live reply", tone: "ask" } })
      .catch(() => {});
  });
  try {
    await start(page);
    await button(page, "Settings").click();
    await page.getByRole("checkbox", { name: /Use live replies/ }).check();
    await button(page, "Close Settings").click();
    const draft = page.getByLabel("Your reply");
    await draft.fill("Hey there!");
    await draft.press("Enter");
    await expect.poll(() => requests).toBe(1);
    await draft.fill("Still thinking about what to say.");
    await button(page, "Minimize Messages").click();
    await startAction(page, "Save & Quit");
    await page.reload();
    const saves = await continueGame(page);
    await saves.getByRole("button", { name: /Manual/ }).click();
    finishRequest();

    const task = button(page, "Messages");
    await expect(task).toContainText("1");
    await expect(draft).toBeHidden();
    await task.click();
    await expect(draft).toHaveValue("Still thinking about what to say.");
    await expect(task).not.toContainText("1");
    const log = page.getByRole("log");
    await expect(log.getByText("Hey there!", { exact: true })).toHaveCount(1);
    await expect(
      log.getByText("hey. still here.", { exact: true }),
    ).toHaveCount(1);
    await expect(log).not.toContainText("late live reply");
    await expect(log).not.toContainText("Still thinking about what to say.");

    await returnToTitle(page, "Night 01");
    await continueGame(page);
    await saves
      .getByRole("button", { name: /Autosave/ })
      .first()
      .click();
    await expect(
      log.getByText("hey. still here.", { exact: true }),
    ).toHaveCount(1);
    await expect(draft).toHaveValue("Still thinking about what to say.");
    expect(requests).toBe(1);
  } finally {
    finishRequest();
  }
});

test("corrupt records leave valid saves available and deletion needs confirmation", async ({
  page,
}) => {
  await start(page);
  await startAction(page, "Save & Quit");
  await page.evaluate(() => {
    const entries = Object.keys(localStorage);
    const manualKey = entries.find((key) => key.endsWith(".manual"));
    if (!manualKey) throw new Error("Expected a manual save");
    const snapshot = JSON.parse(localStorage.getItem(manualKey) ?? "null");
    localStorage.setItem("its-fine.v1.broken.manual", "{");
    localStorage.setItem(
      "its-fine.v1.bad-layout.manual",
      JSON.stringify({
        ...snapshot,
        id: "bad-layout",
        layout: { ...snapshot.layout, visible: ["Unknown window"] },
      }),
    );
    localStorage.setItem(
      "its-fine.v1.bad-chat.manual",
      JSON.stringify({
        ...snapshot,
        id: "bad-chat",
        chat: { ...snapshot.chat, selected: "Unknown contact" },
      }),
    );
  });
  await page.reload();
  const saves = await continueGame(page);
  const manual = saves.locator(".save-row").filter({ hasText: "Manual" });
  await expect(manual).toHaveCount(1);
  await expect(saves.locator(".save-row")).toHaveCount(2);
  await manual.getByRole("button", { name: "Delete save" }).click();
  await manual.getByRole("button", { name: "Cancel" }).click();
  await expect(manual).toHaveCount(1);
  await manual.getByRole("button", { name: "Delete save" }).click();
  await manual.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(manual).toHaveCount(0);
  await page.reload();
  await continueGame(page);
  await expect(manual).toHaveCount(0);
  await saves.getByRole("button", { name: /Autosave/ }).click();
  await expect(page.getByRole("log")).toContainText(stories[0].opener);
});

test("a failed Save & Quit preserves the last checkpoint and leaves the game open for retry", async ({
  page,
  context,
}) => {
  await start(page);
  const draft = page.getByLabel("Your reply");
  await draft.fill("Earlier draft");
  await startAction(page, "Save Game");
  await expect(page.getByText("Saved on this device")).toBeVisible();

  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("its-fine.v1.") && document.body.dataset.blockSaves)
        throw new DOMException("Storage is full", "QuotaExceededError");
      original.call(this, key, value);
    };
    document.body.dataset.blockSaves = "true";
  });
  await draft.fill("More progress since checkpoint");
  await startAction(page, "Save & Quit");
  const error = page.getByRole("alert");
  await expect(error).toContainText("Couldn’t save on this device");
  await expect(draft).toHaveValue("More progress since checkpoint");

  const other = await context.newPage();
  await other.goto("/");
  const previous = await continueGame(other);
  await previous.getByRole("button", { name: /Manual/ }).click();
  await expect(other.getByLabel("Your reply")).toHaveValue("Earlier draft");
  await other.close();

  await page.evaluate(() => {
    delete document.body.dataset.blockSaves;
  });
  await error.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("Saved on this device")).toBeVisible();
  await page.reload();
  const updated = await continueGame(page);
  await updated.getByRole("button", { name: /Manual/ }).click();
  await expect(draft).toHaveValue("More progress since checkpoint");
});

test("storage-disabled mobile browsers can still send messages, play and replay", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Disabled", "SecurityError");
      },
    });
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await start(page);
  await expect(page.getByRole("alert")).toContainText("Couldn’t save");
  const draft = page.getByLabel("Your reply");
  await draft.fill("Sorry I missed your show.");
  await button(page, "Send reply").click();
  await expect(page.getByText("Mira opened up")).toBeVisible();
  await button(page, "Replay").click();
  await expect(draft).toHaveValue("");
});
