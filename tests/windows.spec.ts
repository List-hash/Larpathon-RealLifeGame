import { expect, type Locator, type Page, test } from "@playwright/test";

function button(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}

function panel(page: Page, name: string) {
  return page.getByRole("region", { name, exact: true });
}

async function bounds(element: Locator) {
  const rect = await element.boundingBox();
  if (!rect) throw new Error(`Expected ${element} to be visible`);
  return rect;
}

async function drag(page: Page, handle: Locator, dx: number, dy: number) {
  const box = await bounds(handle);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 4 });
  await page.mouse.up();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await button(page, "Start game").click();
  await expect(page.getByLabel("Your reply")).toBeFocused();
});

test("drag and resize from both corners, maximize and restore the same position", async ({
  page,
}) => {
  const messages = panel(page, "Messages");
  const title = page.getByRole("group", { name: "Messages window controls" });
  const initial = await bounds(messages);
  await drag(page, title, 60, 16);
  await drag(page, messages.locator(".resize.nw"), 18, 20);
  await drag(page, messages.locator(".resize.se"), 30, -12);
  const moved = await bounds(messages);
  expect(moved).toEqual({
    x: initial.x + 78,
    y: initial.y + 36,
    width: initial.width + 12,
    height: initial.height - 32,
  });
  await title.dblclick();
  const maximized = await bounds(messages);
  const bar = await bounds(page.getByRole("navigation", { name: "Taskbar" }));
  expect(maximized).toEqual({ x: 0, y: 0, width: bar.width, height: bar.y });
  await button(page, "Restore Messages").click();
  expect(await bounds(messages)).toEqual(moved);
  await button(page, "Minimize Messages").click();
  await expect(messages).toBeHidden();
  await expect(button(page, "Messages")).toHaveAttribute("data-open", "true");
  await button(page, "Messages").click();
  expect(await bounds(messages)).toEqual(moved);
});

test("title menus and keyboard shortcuts arrange windows with a shared divider", async ({
  page,
}) => {
  const messages = panel(page, "Messages");
  const loop = panel(page, "Loop");
  const icon = button(page, "Messages window menu");
  const initial = await bounds(messages);
  await icon.press("ArrowLeft");
  await icon.press("Shift+ArrowLeft");
  expect(await bounds(messages)).toMatchObject({
    x: initial.x - 16,
    width: initial.width - 16,
  });
  await icon.press("Enter");
  await button(page, "Snap left").press("Enter");
  await page
    .getByRole("group", { name: "Loop window controls" })
    .click({ button: "right" });
  await button(page, "Snap right").click();
  const half = await bounds(messages);
  expect((await bounds(loop)).x).toBe(half.width);
  await drag(page, messages.locator(".resize.e"), 49, 0);
  const left = await bounds(messages);
  const right = await bounds(loop);
  expect(left.width).toBe(half.width + 49);
  expect(right.x).toBe(left.width);
  expect(right.width + left.width).toBe(page.viewportSize()?.width);
  await icon.click();
  await button(page, "Snap top left").click();
  const quarter = await bounds(messages);
  expect(quarter.height).toBe(Math.floor(right.height / 2));
  await button(page, "Maximize Messages").click();
  await button(page, "Restore Messages").click();
  expect(await bounds(messages)).toEqual(quarter);
  await icon.click();
  await button(page, "Snap bottom left").click();
  await icon.click();
  await expect(button(page, "Close")).toBeInViewport({ ratio: 1 });
  await button(page, "Close").press("Enter");
  await expect(messages).toBeHidden();
});

test("show desktop, switch tasks, and close and reopen an unsent draft by keyboard", async ({
  page,
}) => {
  const draft = page.getByLabel("Your reply");
  await draft.fill("Please wait a moment.");
  await button(page, "Show desktop").press("Enter");
  await expect(panel(page, "Messages")).toBeHidden();
  await expect(panel(page, "Loop")).toBeHidden();
  await button(page, "Open Notes").press("Enter");
  await expect(page.getByLabel("Private notes")).toBeFocused();
  const messages = button(page, "Messages");
  await messages.press("Enter");
  await expect(draft).toBeFocused();
  await button(page, "Close Messages").press("Enter");
  await expect(messages).toHaveAttribute("data-open", "false");
  await expect(page.getByLabel("Private notes")).toBeFocused();
  await messages.press("Enter");
  await expect(draft).toHaveValue("Please wait a moment.");
  await expect(page.getByRole("log")).not.toContainText(
    "Please wait a moment.",
  );
});

test.describe("compact windows", () => {
  test.use({ viewport: { width: 360, height: 690 }, hasTouch: true });
  test("touch switches full-window apps and restores a draft", async ({
    page,
  }) => {
    const messages = panel(page, "Messages");
    await expect(panel(page, "Loop")).toBeHidden();
    await expect(button(page, "Maximize Messages")).toBeHidden();
    await page.getByLabel("Your reply").fill("This can wait");
    await button(page, "Files").tap();
    await expect(messages).toBeHidden();
    const files = panel(page, "Files");
    expect((await bounds(files)).width).toBe(360);
    await button(page, "Minimize Files").tap();
    await expect(files).toBeHidden();
    await expect(page.getByLabel("Your reply")).toHaveValue("This can wait");
    await button(page, "Loop").tap();
    await expect(panel(page, "Loop")).toBeVisible();
    await expect(messages).toBeHidden();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(360);
  });
});

test("an app can move to a separate window and return without losing its draft", async ({
  page,
}) => {
  const draft = page.getByLabel("Your reply");
  await draft.fill("Before the move");
  await button(page, "Messages window menu").click();
  const opened = page.waitForEvent("popup");
  await button(page, "Move to new window").click();
  const popup = await opened;
  await expect(button(page, "Snap left")).toBeHidden();
  await expect(popup.getByLabel("Your reply")).toHaveValue("Before the move");
  await popup.getByLabel("Your reply").fill("Now on a second display");
  await popup.close();
  await expect(draft).toHaveValue("Now on a second display");
  await button(page, "Messages window menu").click();
  const reopened = page.waitForEvent("popup");
  await button(page, "Move to new window").click();
  const second = await reopened;
  await second.getByLabel("Your reply").fill("What happened?");
  await second.getByLabel("Your reply").press("Enter");
  await button(page, "Bring back Messages").click();
  await expect(page.getByRole("log")).toContainText("do you remember");
  expect(second.isClosed()).toBeTruthy();
});
