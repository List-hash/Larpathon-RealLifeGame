import { expect, test } from "@playwright/test";

test("the guide opens with the keyboard and returns focus on Escape", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "It's Fine" })).toBeVisible();
  const instructions = page.getByRole("button", { name: "How to play" });
  const guide = page.getByRole("dialog", { name: "How to play" });

  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Start game" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(instructions).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(guide).toBeVisible();
  await expect(guide).toContainText("your friend opens up");
  await expect(guide).toContainText("they leave the chat");
  await page.keyboard.press("Escape");
  await expect(guide).toBeHidden();
  await expect(instructions).toBeFocused();
});

test.describe("small phone", () => {
  test.use({ viewport: { width: 320, height: 568 }, hasTouch: true });

  test("the title and guide fit and can be used by touch", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    const instructions = page.getByRole("button", { name: "How to play" });
    await expect(instructions).toBeInViewport({ ratio: 1 });
    await instructions.tap();
    const close = page.getByRole("button", { name: "Got it" });
    await expect(close).toBeInViewport({ ratio: 1 });
    await close.tap();
    await expect(page.getByRole("dialog")).toBeHidden();
    expect(
      await page.locator("body").evaluate((body) => body.scrollWidth),
    ).toBeLessThanOrEqual(320);
  });
});
