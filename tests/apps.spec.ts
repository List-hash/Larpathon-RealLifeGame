import { expect, type Page, test } from "@playwright/test";
import { stories } from "../src/stories";

function button(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await button(page, "Start game").click();
  await expect(page.getByRole("log")).toContainText("it’s fine.");
});

test("Loop and Files leave the conversation, draft and blank notebook alone", async ({
  page,
}) => {
  const story = stories[0];
  const log = page.getByRole("log");
  const initial = await log.innerText();
  const draft = page.getByLabel("Your reply");
  await draft.fill("I meant to ask you");
  await button(page, "Loop").press("Enter");
  await button(page, "View 1 comment").press("Enter");
  await expect(page.getByText(story.post.comment)).toBeVisible();
  await button(page, "Hide comment").press("Enter");
  await expect(page.getByText(story.post.comment)).toBeHidden();
  await button(page, "Files").press("Enter");
  const memo = button(page, story.file.sidecar);
  await memo.press("Enter");
  await expect(page.getByText(story.file.memo)).toBeVisible();
  const back = button(page, "Back to folder");
  await expect(back).toBeFocused();
  await back.press("Enter");
  await expect(memo).toBeFocused();
  await button(page, story.file.name).press("Enter");
  await expect(page.getByAltText(story.file.alt)).toBeVisible();
  await expect(page.getByText(story.file.detail)).toBeVisible();
  await button(page, "Notes").press("Enter");
  await expect(page.getByLabel("Private notes")).toHaveValue("");
  await button(page, "Messages").press("Enter");
  expect(await log.innerText()).toBe(initial);
  await expect(draft).toHaveValue("I meant to ask you");
});

test("zoom, pan, return to fit and go back to the original photo", async ({
  page,
}) => {
  const story = stories[0];
  await button(page, "Files").click();
  await button(page, story.file.name).click();
  const frame = page.getByRole("region", { name: "Files" }).getByRole("figure");
  await expect(button(page, "Zoom out")).toBeDisabled();
  await button(page, "Zoom in").click();
  await button(page, "Zoom in").click();
  await expect(page.getByLabel("Zoom", { exact: true })).toHaveText("200%");
  const left = () => frame.evaluate((element) => element.scrollLeft);
  await expect.poll(left).toBeGreaterThan(0);
  const before = await left();
  const bounds = await frame.boundingBox();
  if (!bounds) throw new Error("Photo viewer is hidden");
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 50, y);
  await page.mouse.up();
  await expect.poll(left).toBeLessThan(before);
  await button(page, "Zoom out").click();
  await expect(page.getByLabel("Zoom", { exact: true })).toHaveText("150%");
  await button(page, "Fit").click();
  await expect.poll(left).toBe(0);
  await expect(button(page, "Zoom out")).toBeDisabled();
  await button(page, "Back to folder").click();
  await expect(button(page, story.file.name)).toBeFocused();
});

test("a small screen supports editing, finding and replacing private text", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await button(page, "Notes").click();
  const editor = page.getByLabel("Private notes");
  await expect(editor).toBeFocused();
  await editor.fill("Ask Mira\nLook at the blue photo");
  await editor.pressSequentially("!");
  await editor.press("Control+z");
  await expect(editor).toHaveValue("Ask Mira\nLook at the blue photo");
  await editor.press("Control+y");
  await expect(editor).toHaveValue(/photo!$/);
  await editor.press("Backspace");
  await editor.press("Control+f");
  const search = page.getByLabel("Find", { exact: true });
  await expect(search).toBeFocused();
  await search.fill("paper");
  await search.press("Enter");
  await expect(page.getByText("No match")).toBeVisible();
  await search.fill("blue");
  await search.press("Enter");
  await expect(editor).toBeFocused();
  expect(
    await editor.evaluate((node: HTMLTextAreaElement) =>
      node.value.slice(node.selectionStart, node.selectionEnd),
    ),
  ).toBe("blue");
  await page.getByLabel("With", { exact: true }).fill("pink");
  await button(page, "Replace").click();
  await expect(editor).toHaveValue("Ask Mira\nLook at the pink photo");
  await editor.press("Escape");
  await expect(search).toBeHidden();
  await button(page, "Word wrap").click();
  await expect(editor).toHaveAttribute("wrap", "off");
  await button(page, "Close Notes").click();
  const unsaved = page.getByRole("dialog", { name: "Unsaved changes" });
  await unsaved.getByRole("button", { name: "Save" }).click();
  const saveAs = page.getByRole("dialog", { name: "Save as" });
  await saveAs.getByLabel("File name").fill("Questions");
  await saveAs.getByRole("button", { name: "Save", exact: true }).click();
  await button(page, "Notes").click();
  await expect(editor).toHaveValue("Ask Mira\nLook at the pink photo");
  await expect(editor).toHaveAttribute("wrap", "off");
  await button(page, "Messages").click();
  await expect(page.getByRole("log")).not.toContainText("pink photo");
  await expect(page.getByLabel("Your reply")).toHaveValue("");
});

test("Find brings an offscreen occurrence into view across wrapped lines", async ({
  page,
}) => {
  await button(page, "Notes").click();
  const editor = page.getByLabel("Private notes");
  const note = `${"My weekend plans ".repeat(400)}Keep this Friday free`;
  await editor.fill(note);
  await editor.press("Control+Home");
  await editor.press("Control+f");
  const search = page.getByLabel("Find", { exact: true });
  await search.fill("Friday");
  await search.press("Enter");
  const result = await editor.evaluate((text: HTMLTextAreaElement) => ({
    selection: text.value.slice(text.selectionStart, text.selectionEnd),
    below: text.scrollHeight - text.clientHeight - text.scrollTop,
  }));
  expect(result.selection).toBe("Friday");
  expect(result.below).toBeLessThan(2);
  await expect(editor).toHaveValue(note);
});

test("browse a folder tree and search, sort and inspect files at phone width", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await button(page, "Files").click();
  const files = page.getByRole("region", { name: "Files", exact: true });
  const location = files.getByLabel("Location");
  await button(page, "Up").click();
  await expect(location).toHaveValue("Pictures");
  await expect(button(page, "roof-cat.png")).toBeVisible();
  await button(page, "Back").click();
  await expect(button(page, stories[0].file.name)).toBeVisible();
  await button(page, "Forward").click();
  await button(page, "Open folder After the encore").click();
  await location.selectOption("Shared albums");
  await button(page, "Open folder Pier trip").click();
  await button(page, "last-ferry.png").click();
  await expect(files).toContainText("Taken 31 Aug");
  await expect(files).toContainText("Uploaded 1 Sep");
  await button(page, "Back to folder").click();
  await location.selectOption("Recent files");
  await expect(button(page, "last-ferry.png")).toBeVisible();
  await location.selectOption("Downloads");
  await button(page, "List view").click();
  const search = files.getByRole("searchbox");
  await search.fill(".png");
  await files.getByLabel("Sort files").selectOption("Recently opened");
  await expect(files.locator("[data-file]").first()).toContainText(
    "last-ferry.png",
  );
  await files
    .getByRole("checkbox", { name: "Select loop-capture.png" })
    .check();
  await button(page, "Properties").click();
  const properties = page.getByRole("dialog", { name: "Properties" });
  await expect(properties).toContainText(stories[0].post.alt);
  await expect(properties).toContainText(stories[0].post.time);
  await properties.press("Escape");
  await button(page, "Thumbnail view").click();
  await search.fill("nothing matches");
  await expect(files).toContainText("No matching files");
  expect(await files.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
});

test("copy, move, rename, delete and restore files without overwriting a replacement", async ({
  page,
}) => {
  const { name, sidecar, alt } = stories[0].file;
  await button(page, "Files").click();
  const files = page.getByRole("region", { name: "Files", exact: true });
  const select = (name: string) =>
    files.getByRole("checkbox", { name: `Select ${name}` }).check();
  async function transfer(command: "Move" | "Copy", destination: string) {
    await button(page, command).click();
    const prompt = page.getByRole("dialog", { name: `${command} to` });
    await prompt.getByLabel("Folder").selectOption(destination);
    await prompt.getByRole("button", { name: command }).click();
  }
  await select(name);
  await select(sidecar);
  await transfer("Copy", "Documents");
  await button(page, "Documents").click();
  await expect(button(page, sidecar)).toBeVisible();
  await select(name);
  await button(page, "Rename").click();
  const dialog = page.getByRole("dialog", { name: "Rename file" });
  await dialog.getByLabel("File name").fill("copy.png");
  await dialog.getByRole("button", { name: "Rename" }).click();
  await expect(button(page, "copy.png")).toBeVisible();
  await transfer("Move", "Downloads");
  await expect(button(page, "copy.png")).toBeHidden();
  await button(page, "Downloads").click();
  await expect(button(page, "copy.png")).toBeVisible();

  await button(page, "After the encore").click();
  await select(name);
  await button(page, "Delete").click();
  await expect(button(page, name)).toBeHidden();
  await button(page, "Downloads").click();
  await select("copy.png");
  await transfer("Copy", "Album");
  await button(page, "After the encore").click();
  await select("copy.png");
  await button(page, "Rename").click();
  await dialog.getByLabel("File name").fill(name);
  await dialog.getByRole("button", { name: "Rename" }).click();
  await button(page, "Recycle Bin").click();
  await select(name);
  await button(page, "Restore").click();
  await button(page, "After the encore").click();
  await expect(button(page, name)).toBeVisible();
  await button(page, "front-row (2).png").click();
  await expect(files.getByAltText(alt)).toBeVisible();
  await page.reload();
  await button(page, "Continue").click();
  await page.getByRole("button", { name: /Autosave/ }).click();
  await expect(files).toContainText("front-row (2).png");
  await expect(files.getByAltText(alt)).toBeVisible();
});

test("folders and pictures keep independent locations, zoom and orientation", async ({
  page,
}) => {
  const files = page.getByRole("region", { name: "Files", exact: true });
  const other = page.getByRole("region", { name: "Files 2", exact: true });
  const photos = page.getByRole("region", { name: "Photos", exact: true });
  await button(page, "Files").click();
  await button(page, "New folder window").click();
  await other.getByLabel("Location").selectOption("Downloads");
  await expect(other).toContainText("ferry-times.txt");
  await files
    .getByRole("button", { name: stories[0].file.name })
    .press("Enter");
  await button(page, "Open in Photos").click();
  await photos.getByRole("button", { name: "Zoom in" }).click();
  await expect(photos.getByLabel("Zoom", { exact: true })).toHaveText("150%");
  await expect(files.getByLabel("Zoom", { exact: true })).toHaveText("100%");
  await photos.getByRole("button", { name: "Rotate clockwise" }).click();
  const frame = photos.getByRole("figure");
  await expect
    .poll(() => frame.evaluate((el) => el.clientHeight > el.clientWidth))
    .toBe(true);
  await photos.getByRole("button", { name: "Next photo" }).click();
  await expect(photos.getByAltText(stories[0].post.alt)).toBeVisible();
  await expect(files.getByAltText(stories[0].file.alt)).toBeVisible();
  await photos.getByRole("button", { name: "Previous photo" }).click();
  await expect(photos.getByAltText(stories[0].file.alt)).toBeVisible();
  await expect(other.getByLabel("Location")).toHaveValue("Downloads");
});

test("dragging a photo opens a cancellable preview, preserving draft and history", async ({
  page,
}) => {
  const draft = page.getByLabel("Your reply");
  const log = page.getByRole("log");
  const before = await log.innerText();
  await draft.fill("about tonight");
  await button(page, "Files").click();
  await button(page, stories[0].file.name).locator("img").dragTo(log);
  await button(page, "Remove attachment").click();
  await expect(button(page, "Remove attachment")).toBeHidden();
  await expect(draft).toHaveValue("about tonight");
  expect(await log.innerText()).toBe(before);
});

test("browse Loop profiles and tags, then compare the posted crop with the original", async ({
  page,
}) => {
  await button(page, "Night 01").click();
  await page.getByRole("button", { name: /In the margins/ }).click();
  const story = stories.find((item) => item.id === "print");
  if (!story) throw new Error("Missing poster story");
  await button(page, "Loop").press("Enter");
  await button(page, "View 1 comment").click();
  const loop = page.getByRole("region", { name: "Loop" });
  await loop
    .getByRole("button", { name: "@pippin", exact: true })
    .first()
    .click();
  await expect(loop.getByRole("article")).toHaveCount(1);
  await expect(loop).toContainText("Roof cat");
  await loop.getByText(/Edited/).click();
  await expect(loop.getByText("Thought he’d moved away.")).toBeVisible();
  await button(page, "#afterhours").click();
  await expect(loop.getByRole("article")).toHaveCount(2);
  await expect(loop.getByText("Friends", { exact: true })).toBeVisible();
  await button(page, "All posts").click();
  await button(page, "Open picture from @nightbus").click();
  const photos = page.getByRole("region", { name: "Photos" });
  await photos.getByRole("button", { name: "Compare" }).click();
  await expect(photos.getByAltText(story.file.alt)).toBeVisible();
  await expect(photos.getByAltText(story.post.alt)).toBeVisible();
  await expect(photos.getByAltText(story.post.alt)).not.toHaveCSS(
    "transform",
    "none",
  );
  await expect(photos.getByAltText(story.file.alt)).toHaveCSS(
    "transform",
    "none",
  );
  await expect(page.getByRole("log")).toContainText(story.opener);
});

test("save and rename Notes files, cancel closing and choose what to discard", async ({
  page,
}) => {
  await button(page, "Notes").click();
  const editor = page.getByLabel("Private notes");
  const dialog = page.getByRole("dialog");
  await editor.fill("draft one");
  await editor.press("Control+s");
  await dialog.getByLabel("File name").fill("First");
  await dialog.getByRole("button", { name: "Save" }).click();
  await button(page, "Rename").click();
  await dialog.getByLabel("File name").fill("Notes from Friday");
  await dialog.getByRole("button", { name: "Rename" }).click();
  await editor.fill("draft two");
  await button(page, "Close Notes").click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(editor).toBeFocused();
  await expect(editor).toHaveValue("draft two");
  await button(page, "New").click();
  await dialog.getByRole("button", { name: "Discard" }).click();
  await expect(editor).toHaveValue("");
  await editor.press("Control+z");
  await expect(editor).toHaveValue("");
  await button(page, "Open").click();
  await dialog.getByRole("button", { name: /Notes from Friday.txt/ }).click();
  await expect(editor).toHaveValue("draft one");
  await editor.fill("new private draft");
  await button(page, "Files").click();
  await button(page, "Documents").click();
  await button(page, "Notes from Friday.txt").click();
  await expect(page.getByText("draft one", { exact: true })).toBeVisible();
  await page.reload();
  await button(page, "Continue").click();
  await page.getByRole("button", { name: /Autosave/ }).click();
  await button(page, "Notes").click();
  await expect(editor).toHaveValue("new private draft");
  await button(page, "Notes window menu").click();
  await button(page, "Close").click();
  await dialog.getByRole("button", { name: "Discard" }).click();
  await button(page, "Notes").click();
  await expect(editor).toHaveValue("draft one");
  await expect(page.getByRole("log")).not.toContainText("draft");
});

test("a bookmarked Loop post leads to a private chat, with separate drafts on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const draft = page.getByLabel("Your reply");
  await draft.fill("Mira draft");
  await button(page, "Loop").click();
  const feed = page.getByRole("region", { name: "Loop", exact: true });
  await expect(feed.getByRole("article")).toHaveCount(8);
  await feed
    .getByRole("button", { name: /Save post by June/ })
    .first()
    .click();
  await button(page, "Saved (1)").click();
  await expect(feed.getByRole("article")).toHaveCount(1);
  await button(page, "Profile of June").click();
  await button(page, "Message June").click();
  await expect(draft).toBeFocused();
  await draft.fill("What did you see tonight?");
  await draft.press("Enter");
  await expect(page.getByRole("log")).toContainText("house light");
  await draft.fill("June draft");
  await button(page, "Sol").click();
  await draft.fill("Sol draft");
  await button(page, "Mira").click();
  await expect(draft).toHaveValue("Mira draft");
  await button(page, "Start").click();
  await button(page, "Save & Quit").click();
  await button(page, "Continue").click();
  await page
    .getByRole("button", { name: /Manual/ })
    .first()
    .click();
  await button(page, "Sol").click();
  await expect(draft).toHaveValue("Sol draft");
  await button(page, "June").click();
  await expect(draft).toHaveValue("June draft");
  await button(page, "Loop").click();
  await button(page, "All posts").click();
  await button(page, "Saved (1)").click();
  await expect(feed).toContainText("One mic, one lamp");
  expect(
    await feed
      .locator(".feed")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
});
