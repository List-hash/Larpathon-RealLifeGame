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
