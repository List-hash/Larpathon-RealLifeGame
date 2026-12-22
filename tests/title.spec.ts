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

test("minimize and restore the launcher, change settings and open apps directly", async ({
  page,
}) => {
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const title = page.getByRole("heading", { name: "It's Fine" });
  await button("Minimize title").click();
  await expect(title).toBeHidden();
  await button("It's Fine").click();
  await expect(title).toBeVisible();
  await button("Close title").click();
  await button("Start").click();
  await page
    .locator("#programs")
    .getByRole("button", { name: "It's Fine" })
    .click();
  await expect(title).toBeVisible();
  await button("Mute sounds").click();
  await button("Settings").click();
  await expect(page.getByLabel("Desktop sounds")).not.toBeChecked();
  for (const name of ["Classic", "Moonlight", "Skyline"]) {
    await page.getByLabel(name).check();
    await expect(page.getByRole("main")).toHaveAttribute(
      "data-wallpaper",
      name,
    );
  }
  await button("Close").click();
  await page.reload();
  await expect(page.getByRole("main")).toHaveAttribute(
    "data-wallpaper",
    "Skyline",
  );
  await button("Enable sounds").click();
  await expect(button("Mute sounds")).toBeVisible();
  await button("Open Notes").click();
  await expect(page.getByLabel("Private notes")).toBeFocused();
  await button("Start").click();
  await page
    .locator("#programs")
    .getByRole("button", { name: "Messages" })
    .click();
  await expect(page.getByLabel("Your reply")).toBeFocused();
});

test("short landscape phones can launch, save and return to a full title menu", async ({
  page,
}) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await expect(button("How to play")).toBeInViewport({ ratio: 1 });
  await expect(button("Start game")).toBeInViewport({ ratio: 1 });
  await button("Start game").click();
  await expect(page.getByLabel("Your reply")).toBeInViewport({ ratio: 1 });
  await button("Start").click();
  await button("Save & Quit").click();
  for (const label of ["Continue", "Start game", "How to play"])
    await expect(button(label)).toBeInViewport({ ratio: 1 });
});
