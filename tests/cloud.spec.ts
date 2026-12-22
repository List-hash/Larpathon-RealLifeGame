import { expect, type Page, test } from "@playwright/test";
import { initialAppState } from "../src/library";
import type { Save, Snapshot } from "../src/saves";

const cloud = { url: "https://cloud.invalid", key: "public-test-key" };
const first = "00000000-0000-4000-8000-000000000001";
const second = "00000000-0000-4000-8000-000000000002";
type Row = {
  owner_id: string;
  playthrough_id: string;
  kind: Save["kind"];
  change_id: string;
  revision: number;
  updated_at: string;
  snapshot: Snapshot & { version: number; copy?: boolean };
};

// A shared store for isolated browser contexts. Supabase and the play API are
// intercepted separately, including authentication and the revision filters.
async function device(page: Page, rows: Row[] = []) {
  const state = {
    offline: false,
    loseResponse: false,
    holdRead: undefined as Promise<void> | undefined,
    holdWrite: undefined as Promise<void> | undefined,
    tokens: new Set<string>(),
    rows,
  };
  await page.route("**/api/play**", (route) => {
    expect(route.request().method()).toBe("GET");
    state.tokens.add(route.request().headers().authorization ?? "guest");
    return route.fulfill({
      json: {
        enabled: false,
        cloud,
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
  await page.route(`${cloud.url}/**`, async (route) => {
    const request = route.request();
    const { pathname, searchParams } = new URL(request.url());
    const method = request.method();
    if (method === "OPTIONS") return route.fulfill({ status: 204 });
    expect(request.headers().apikey).toBe(cloud.key);
    const data = request.postDataJSON();
    if (pathname === "/auth/v1/otp" || pathname === "/auth/v1/logout")
      return route.fulfill({ json: {} });
    if (pathname === "/auth/v1/verify") {
      expect(data).toMatchObject({ token: "000000", type: "email" });
      const id = data.email === "one@example.invalid" ? first : second;
      return route.fulfill({
        json: {
          access_token: id,
          refresh_token: "test",
          expires_in: 3600,
          user: { id, email: data.email },
        },
      });
    }
    expect(pathname).toBe("/rest/v1/game_saves");
    const owner = request.headers().authorization?.slice(7);
    if (owner !== first && owner !== second)
      return route.fulfill({ status: 401 });
    if (state.offline) return route.abort("internetdisconnected");
    const matching = rows.filter(
      (row) =>
        row.owner_id === owner &&
        [...searchParams].every(
          ([key, value]) =>
            !value.startsWith("eq.") ||
            value.slice(3) === String(row[key as keyof Row]),
        ),
    );
    if (method === "GET") {
      await state.holdRead;
      return route.fulfill({ json: matching });
    }
    expect(request.headers().prefer).toBe("return=representation");
    if (method === "DELETE") {
      for (const row of matching) rows.splice(rows.indexOf(row), 1);
      return route.fulfill({ json: matching });
    }
    const updated_at = new Date().toISOString();
    if (method === "POST") {
      expect(data.owner_id).toBe(owner);
      if (
        matching.some(
          (row) =>
            row.playthrough_id === data.playthrough_id &&
            row.kind === data.kind,
        )
      )
        return route.fulfill({ status: 409 });
      const row: Row = { ...data, revision: 1, updated_at };
      rows.push(row);
      await state.holdWrite;
      if (state.loseResponse) {
        state.loseResponse = false;
        return route.abort("internetdisconnected");
      }
      return route.fulfill({ status: 201, json: [row] });
    }
    expect(method).toBe("PATCH");
    expect(searchParams.get("revision")).toMatch(/^eq\.\d+$/);
    for (const row of matching)
      Object.assign(row, data, { revision: row.revision + 1, updated_at });
    return route.fulfill({ json: matching });
  });
  await page.goto("/");
  return state;
}

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });
async function action(page: Page, name: string) {
  await button(page, "Start").click();
  await button(page, name).click();
}
async function signIn(page: Page, account = "one") {
  await button(page, "Cloud saves").click();
  await page.getByLabel("Email address").fill(`${account}@example.invalid`);
  await page.getByLabel("Email address").press("Enter");
  const input = page.getByLabel("Code from your email");
  await expect(input).toBeFocused();
  await input.fill("000000");
  await input.press("Enter");
  await expect(button(page, "Sign out")).toBeVisible();
}
async function close(page: Page) {
  await button(page, "Close Cloud saves").click();
}
async function quit(page: Page) {
  await action(page, "Save & Quit");
  await expect(page.getByText("Saved to cloud", { exact: true })).toBeVisible();
}
async function resume(page: Page, kind: RegExp) {
  await button(page, "Continue").click();
  await button(page, kind).click();
}

test("choose a guest checkpoint at zero energy, then restore cloud saves on a second device", async ({
  page,
  browser,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const laptop = await device(page);
  await button(page, "Start game").click();
  await page.getByLabel("Your reply").fill("The manual checkpoint");
  await action(page, "Save Game");
  await page.getByLabel("Your reply").fill("Stay on this device");
  await action(page, "Cloud saves");
  await expect(
    page.getByText(/chats, unsent drafts and private Notes/),
  ).toBeVisible();
  await close(page);
  await button(page, "Night 01").click();
  await button(page, "Back to title").click();
  await signIn(page);
  const dialog = page.getByRole("dialog");
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await expect(dialog.getByRole("checkbox")).toHaveCount(2);
  await expect(button(page, "Copy selected saves")).toBeDisabled();
  await dialog.getByRole("checkbox", { name: /Manual/ }).check();
  await button(page, "Copy selected saves").click();
  await expect(dialog.getByText("Saved to cloud")).toBeVisible();
  expect(laptop.rows).toHaveLength(1);
  expect(JSON.stringify(laptop.rows)).not.toContain("Stay on this device");
  expect(laptop.tokens.has(`Bearer ${first}`)).toBeTruthy();
  await close(page);
  await resume(page, /Manual/);
  await expect(page.getByLabel("Your reply")).toHaveValue(
    "The manual checkpoint",
  );
  await page.getByLabel("Your reply").fill("Second draft");
  await button(page, "Notes").click();
  await page.getByLabel("Private notes").fill("Unsaved note");
  await quit(page);
  expect(laptop.rows).toHaveLength(3);
  for (const { snapshot } of laptop.rows) {
    expect(snapshot.version).toBe(1);
    expect(JSON.stringify(snapshot)).not.toMatch(
      /access_token|refresh_token|energy|battery|transcript|audio|captions/,
    );
  }
  const phone = await browser.newPage();
  await device(phone, laptop.rows);
  await signIn(phone);
  await close(phone);
  await button(phone, "Continue").click();
  await expect(button(phone, /Manual.*Saved to cloud/)).toHaveCount(2);
  await button(phone, /Autosave.*Saved to cloud/).click();
  await expect(phone.getByLabel("Private notes")).toHaveValue("Unsaved note");
  await button(phone, "Messages").click();
  await expect(phone.getByLabel("Your reply")).toHaveValue("Second draft");
  await phone.close();
});

test("pending uploads stay with their owner through sign out, account changes and reload", async ({
  page,
}) => {
  const service = await device(page);
  await signIn(page);
  await close(page);
  service.offline = true;
  await button(page, "Start game").click();
  await page.getByLabel("Your reply").fill("Only for account one");
  await action(page, "Save & Quit");
  await expect(page.getByRole("dialog")).toContainText(
    "Other devices will see the last synced save",
  );
  await button(page, "Quit anyway").click();
  await button(page, "Continue").click();
  await expect(button(page, /Sync pending/)).toHaveCount(2);
  await button(page, "Close Continue").click();
  await button(page, "Cloud saves").click();
  await button(page, "Sign out").click();
  await close(page);
  await expect(button(page, "Continue")).toHaveCount(0);
  service.offline = false;
  await signIn(page, "two");
  await button(page, "Sync now").click();
  await expect(page.getByText("Sync complete")).toBeVisible();
  expect(service.rows).toHaveLength(0);
  await button(page, "Sign out").click();
  await close(page);
  service.offline = true;
  await signIn(page);
  await close(page);
  await page.reload();
  await expect(button(page, "Continue")).toBeVisible();
  service.offline = false;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => service.rows.length).toBe(2);
  expect(service.rows.every((row) => row.owner_id === first)).toBeTruthy();
  await button(page, "Continue").click();
  const manual = page.locator(".save-row").filter({ hasText: "Manual" });
  await manual.getByRole("button", { name: "Delete save" }).click();
  await manual.getByRole("button", { name: "Delete", exact: true }).click();
  await expect
    .poll(() => service.rows.map((row) => row.kind))
    .toEqual(["auto"]);
  await button(page, /Autosave/).click();
  await expect(page.getByLabel("Your reply")).toHaveValue(
    "Only for account one",
  );
});

test("a stale autosave becomes a separate playthrough and subsequent edits follow that copy", async ({
  page,
  browser,
}) => {
  const laptop = await device(page);
  await signIn(page);
  await close(page);
  await button(page, "Start game").click();
  await page.getByLabel("Your reply").fill("First version");
  await quit(page);
  laptop.offline = true;
  await resume(page, /Autosave/);
  await page.getByLabel("Your reply").fill("Offline laptop");
  const phone = await browser.newPage();
  await device(phone, laptop.rows);
  await signIn(phone);
  await close(phone);
  await resume(phone, /Autosave/);
  await phone.getByLabel("Your reply").fill("Phone version");
  await quit(phone);
  await phone.close();
  laptop.offline = false;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect
    .poll(() => laptop.rows.filter((row) => row.snapshot.copy).length)
    .toBe(1);
  await page.getByLabel("Your reply").fill("New laptop edits");
  await quit(page);
  await button(page, "Continue").click();
  await expect(button(page, /Autosave.*Saved to cloud/)).toHaveCount(2);
  await expect(button(page, /Conflict copy/)).toHaveCount(2);
  const autos = laptop.rows.filter((row) => row.kind === "auto");
  expect(JSON.stringify(autos.find((row) => row.snapshot.copy))).toContain(
    "New laptop edits",
  );
  expect(JSON.stringify(autos.find((row) => !row.snapshot.copy))).toContain(
    "Phone version",
  );
  await button(page, /Autosave.*Conflict copy/).click();
  await expect(page.getByLabel("Your reply")).toHaveValue("New laptop edits");
});

test("a lost write confirmation can be retried without creating a conflict copy", async ({
  page,
}) => {
  const service = await device(page);
  await signIn(page);
  await close(page);
  service.loseResponse = true;
  await button(page, "Start game").click();
  await action(page, "Save & Quit");
  await button(page, "Quit anyway").click();
  await button(page, "Cloud saves").click();
  await button(page, "Sync now").click();
  await expect(page.getByText("Sync complete")).toBeVisible();
  expect(service.rows).toHaveLength(2);
  expect(service.rows.some((row) => row.snapshot.copy)).toBeFalsy();
});

test("a late save list cannot leak to another account and a malformed variation does not hide valid saves", async ({
  page,
}) => {
  const variation = {
    opener: "Did you see the last song?",
    hint: "A test hint",
    invitation: "A test question",
    confession: "A test answer",
  };
  function story(id: string, opener: string): Row {
    return {
      owner_id: first,
      playthrough_id: id,
      kind: "auto",
      change_id: id,
      revision: 3,
      updated_at: new Date().toISOString(),
      snapshot: {
        id,
        night: "encore",
        apps: initialAppState,
        version: 1,
        variation: { ...variation, opener },
      },
    };
  }
  const service = await device(page, [
    story("broken", ""),
    story("working", variation.opener),
  ]);
  let release = () => {};
  service.holdRead = new Promise<void>((resolve) => {
    release = resolve;
  });
  const read = page.waitForRequest(`${cloud.url}/rest/v1/game_saves**`);
  await signIn(page);
  await read;
  await button(page, "Sign out").click();
  await close(page);
  await signIn(page, "two");
  release();
  await button(page, "Sync now").click();
  await expect(page.getByText("Sync complete")).toBeVisible();
  await button(page, "Sign out").click();
  await close(page);
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter((key) =>
        key.startsWith("its-fine.cloud."),
      ),
    ),
  ).toEqual([]);
  await signIn(page);
  await close(page);
  await button(page, "Continue").click();
  await expect(page.locator(".save-row")).toHaveCount(1);
  await button(page, /Variation.*Autosave/).click();
  await expect(page.getByRole("log")).toContainText(variation.opener);
});

test("editing during an upload keeps the new draft without forking", async ({
  page,
}) => {
  const service = await device(page);
  await signIn(page);
  await close(page);
  let release = () => {};
  service.holdWrite = new Promise<void>((resolve) => {
    release = resolve;
  });
  await button(page, "Start game").click();
  const draft = page.getByLabel("Your reply");
  await draft.fill("First draft");
  await expect.poll(() => service.rows.length).toBe(1);
  await draft.fill("Edited while waiting");
  release();
  await quit(page);
  expect(service.rows).toHaveLength(2);
  const auto = service.rows.find((row) => row.kind === "auto");
  expect(auto?.snapshot.chat?.Mira.draft).toBe("Edited while waiting");
  expect(auto?.revision).toBeGreaterThan(1);
});
