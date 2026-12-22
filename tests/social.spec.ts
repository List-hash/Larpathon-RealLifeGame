import { expect, type Page, test } from "@playwright/test";
import { stories } from "../src/stories";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const battery = (page: Page) =>
  page.getByRole("button", { name: /^Social Battery/ });
async function start(page: Page) {
  await page.goto("/");
  await expect(battery(page)).toHaveAccessibleName(
    /100\/100 · Live replies available/,
  );
  await button(page, "Start game").click();
}
async function send(page: Page, line: string) {
  const d = page.getByLabel("Your reply");
  await d.fill(line);
  await d.press("Enter");
}
async function enable(page: Page) {
  await battery(page).click();
  await page.getByLabel("Use live replies for both friends").check();
  await button(page, "Keep playing").click();
}
test("Hills loads and the taskbar shows one persistent balance for every friend and tab", async ({
  page,
  context,
}) => {
  await start(page);
  await expect(page.getByRole("main")).toHaveAttribute(
    "data-wallpaper",
    "Hills",
  );
  const img = await page.getByRole("main").evaluate(async (el) => {
    const image = new Image();
    image.src = getComputedStyle(el).backgroundImage.split('"')[1] ?? "";
    await image.decode();
    return image.naturalWidth;
  });
  expect(img).toBeGreaterThan(1000);
  await enable(page);
  const other = await context.newPage();
  await other.goto("/");
  await expect(battery(other)).toHaveAccessibleName(/100\/100/);
  await button(page, "Pippin").click();
  await send(page, "what");
  await send(page, "happened?");
  await expect(page.getByRole("log")).toContainText(
    stories[0].pippin.witnessed,
  );
  await expect(battery(page)).toHaveAccessibleName(/95\/100/);
  await expect(battery(other)).toHaveAccessibleName(/95\/100/);
  await other.close();
  await button(page, "Mira").click();
  await send(page, "Sorry I missed your show");
  await expect(
    page.getByRole("heading", { name: "Mira opened up" }),
  ).toBeVisible();
  await expect(battery(page)).toHaveAccessibleName(/90\/100/);
  await button(page, "Replay").click();
  await expect(battery(page)).toHaveAccessibleName(/90\/100/);
  await page.reload();
  await expect(battery(page)).toHaveAccessibleName(/90\/100/);
  await button(page, "Continue").click();
  await page
    .getByRole("button", { name: /Autosave/ })
    .first()
    .click();
  await expect(battery(page)).toHaveAccessibleName(/90\/100/);
  await expect(page.getByText(/Free chat/)).toBeVisible();
});

test("generated motivations cost ten once and survive replay and save", async ({
  page,
}) => {
  await page.goto("/");
  await button(page, "New variation · 10 energy").click();
  await expect(battery(page)).toHaveAccessibleName(/90\/100/);
  const log = page.getByRole("log");
  await expect(log).not.toContainText(stories[0].opener);
  const opening = await log.innerText();
  await send(page, "Sorry about missing your show");
  await expect(page.getByText("Mira opened up")).toBeVisible();
  await expect(log).not.toContainText(stories[0].confession);
  await button(page, "Replay").click();
  await expect(log).toHaveText(opening, { useInnerText: true });
  await button(page, "Start").click();
  await button(page, "Save & Quit").click();
  await button(page, "Continue").click();
  await page.getByRole("button", { name: /Variation.*Manual/ }).click();
  await expect(log).toHaveText(opening, { useInnerText: true });
  await expect(battery(page)).toHaveAccessibleName(/90\/100/);
});
test("at zero a full free game, notes and save & quit remain accessible on a phone", async ({
  page,
}) => {
  const sent: string[] = [];
  await page.setViewportSize({ width: 320, height: 568 });
  await page.route("**/api/play*", (route) => {
    if (route.request().method() !== "GET")
      sent.push(route.request().postData() ?? "");
    return route.fulfill({
      json: {
        enabled: true,
        battery: {
          energy: 0,
          available: false,
          canCall: false,
          canGenerate: false,
          retryAt: null,
        },
      },
    });
  });
  await page.goto("/");
  await expect(battery(page)).toHaveAccessibleName(
    /0\/100 · Live replies unavailable/,
  );
  await expect(button(page, "New variation · 10 energy")).toBeDisabled();
  await button(page, "Start game").click();
  await expect(battery(page)).toBeInViewport({ ratio: 1 });
  await button(page, "Notes").click();
  await page.getByLabel("Private notes").fill("only me");
  await battery(page).click();
  await expect(page.getByRole("meter")).toHaveAttribute("value", "0");
  await button(page, "Save & Quit").click();
  await button(page, "Continue").click();
  await page.getByRole("button", { name: /Manual/ }).click();
  await expect(page.getByLabel("Private notes")).toHaveValue("only me");
  await button(page, "Messages").click();
  await send(page, "What happened?");
  await expect(page.getByRole("log")).toContainText(stories[0].hint);
  await send(page, "I’m listening.");
  await expect(page.getByText("Mira opened up")).toBeVisible();
  await button(page, "Replay").click();
  await send(page, "Whatever");
  await expect(page.getByRole("log")).toContainText("please don’t push");
  await send(page, "Just tell me");
  await expect(page.getByText("Mira left the chat")).toBeVisible();
  expect(sent).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("a shared limit pauses enhanced replies without draining a full balance", async ({
  page,
}) => {
  let limited = false;
  await page.route("**/api/play*", async (route) => {
    if (!limited) return route.continue();
    return route.fulfill({
      json: {
        enabled: true,
        battery: {
          energy: 100,
          available: false,
          canCall: false,
          canGenerate: false,
          retryAt: Date.now() + 60000,
        },
      },
    });
  });
  await start(page);
  await enable(page);
  limited = true;
  await battery(page).click();
  await expect(page.getByText(/Check again around/)).toBeVisible();
  await button(page, "Keep playing").click();
  await expect(page.getByText(/Free chat/)).toBeVisible();
  await send(page, "What happened?");
  await expect(page.getByRole("log")).toContainText(stories[0].hint);
  await expect(battery(page)).toHaveAccessibleName(
    /100\/100 · Live replies unavailable/,
  );
  limited = false;
  await enable(page);
  await send(page, "I’m here to listen");
  await expect(page.getByText("Mira opened up")).toBeVisible();
  await expect(battery(page)).toHaveAccessibleName(/95\/100/);
});
