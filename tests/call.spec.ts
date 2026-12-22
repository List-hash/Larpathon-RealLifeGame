import { expect, type Page, test } from "@playwright/test";
import { stories } from "../src/stories";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const signal = (page: Page, event: string, detail = "") =>
  page.evaluate(
    ([name, line]) => {
      window.dispatchEvent(new CustomEvent(String(name), { detail: line }));
    },
    [event, detail],
  );

// Exercise the browser's speech events without recording audio or using an
// installed language pack. Every call must select the local voice explicitly.
async function begin(page: Page, mode = "available") {
  await page.addInitScript((state) => {
    let engine = state;
    let active: Recognition | null = null;
    const data = () => document.documentElement.dataset;
    class Recognition {
      processLocally = false;
      static async available(options: { processLocally: boolean }) {
        if (!options.processLocally) throw new Error("Remote processing");
        return engine;
      }
      static async install() {
        engine = "available";
        data().installed = "yes";
        return true;
      }
      start() {
        if (!this.processLocally) throw new Error("Microphone must stay local");
        active = this;
        data().mic = "on";
      }
      abort() {
        active = null;
        data().mic = "off";
      }
      onerror?: (event: { error: string }) => void;
      onspeechstart?: () => void;
      onspeechend?: () => void;
      onresult?: (event: unknown) => void;
    }
    class Utterance {
      text: string;
      constructor(text: string) {
        this.text = text;
      }
      voice?: { localService: boolean };
      onstart?: () => void;
      onend?: () => void;
    }
    let output: Utterance | undefined;
    Object.defineProperties(window, {
      SpeechRecognition: { value: Recognition },
      SpeechSynthesisUtterance: { value: Utterance },
      speechSynthesis: {
        value: {
          getVoices() {
            return [
              { lang: "en-US", localService: false },
              { lang: "en-GB", localService: state !== "remote" },
            ];
          },
          speak(utterance: Utterance) {
            if (!utterance.voice?.localService)
              throw new Error("Selected a remote voice");
            output = utterance;
            data().speaking = utterance.text;
            utterance.onstart?.();
          },
          cancel() {
            output = undefined;
            delete data().speaking;
          },
        },
      },
    });
    window.addEventListener("beginSpeech", () => active?.onspeechstart?.());
    window.addEventListener("deny", () =>
      active?.onerror?.({ error: "not-allowed" }),
    );
    window.addEventListener("fragment", (event) => {
      const fragment = (event as CustomEvent<string>).detail;
      active?.onresult?.({
        resultIndex: 1,
        results: [
          { 0: { transcript: "I’m sorry I missed" }, isFinal: true },
          {
            0: { transcript: fragment },
            isFinal: fragment === "your open mike.",
          },
        ],
      });
    });
    window.addEventListener("spoken", (event) => {
      active?.onspeechend?.();
      active?.onresult?.({
        resultIndex: 0,
        results: [
          {
            0: { transcript: (event as CustomEvent<string>).detail },
            isFinal: true,
          },
        ],
      });
    });
    window.addEventListener("finishReply", () => {
      delete data().speaking;
      output?.onend?.();
      output = undefined;
    });
  }, mode);
  await page.goto("/");
  await button(page, "Start game").click();
}

async function start(page: Page, friend = "Mira") {
  await button(page, `Call ${friend}`).click();
  await button(page, "Start call").click();
  await expect(page.locator("html")).toHaveAttribute("data-mic", "on");
}

test("a private call can be interrupted, repeated and finished without changing the text log", async ({
  page,
}) => {
  await begin(page);
  await button(page, "Pippin").click();
  const transcript = await page.getByRole("log").innerText();
  await start(page, "Pippin");
  const bar = page.getByRole("region", { name: "Call with Pippin" });
  await bar.getByRole("button", { name: "Live captions" }).click();
  await signal(page, "spoken", "What happened at the festival? PrivatelyAsked");
  await expect(bar).toContainText(stories[0].pippin.witnessed);
  await button(page, "Interrupt").click();
  await expect(page.locator("html")).toHaveAttribute("data-mic", "on");
  await button(page, "Repeat").click();
  await expect(bar).toContainText(stories[0].pippin.witnessed);
  await signal(page, "finishReply");
  await bar.getByRole("button", { name: "Open Notes" }).click();
  await page.getByLabel("Private notes").fill("A note I wrote myself");
  await expect(bar).toBeVisible();
  await button(page, "End call").click();
  await expect(page.locator("html")).toHaveAttribute("data-mic", "off");
  await expect(bar).toHaveCount(0);
  await button(page, "Messages").click();
  expect(await page.getByRole("log").innerText()).toBe(transcript);
  await button(page, "Mira").click();
  await start(page);
  await signal(page, "spoken", "What happened tonight?");
  await expect(page.locator("html")).toHaveAttribute(
    "data-speaking",
    stories[0].hint,
  );
  await signal(page, "finishReply");
  await signal(page, "spoken", "I am here to listen.");
  await expect(page.locator("html")).toHaveAttribute(
    "data-speaking",
    stories[0].confession,
  );
  await expect(button(page, "End call")).toBeVisible();
  await signal(page, "finishReply");
  await expect(button(page, "End call")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Mira opened up" }),
  ).toBeVisible();
  const saves = await page.evaluate(() => JSON.stringify(localStorage));
  expect(saves).toContain("A note I wrote myself");
  for (const line of [
    "PrivatelyAsked",
    stories[0].pippin.witnessed,
    stories[0].confession,
    "I am here to listen.",
  ])
    expect(saves).not.toContain(line);
});

test("the player chooses installation, can mute and resume, and closing Messages releases the mic", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 690 });
  await page.clock.install();
  await begin(page, "downloadable");
  await button(page, "Call Mira").click();
  await expect(page.getByText(/Calls aren’t saved/)).toBeVisible();
  await button(page, "Start call").click();
  const html = page.locator("html");
  await expect(html).not.toHaveAttribute("data-mic", "on");
  await expect(html).not.toHaveAttribute("data-installed", "yes");
  await button(page, "Install English pack").click();
  await button(page, "Start call").click();
  await button(page, "Mute").click();
  await expect(html).toHaveAttribute("data-mic", "off");
  await signal(page, "spoken", "Shut up");
  await button(page, "Unmute").click();
  await expect(html).toHaveAttribute("data-mic", "on");
  await page.clock.fastForward(31_000);
  await expect(html).toHaveAttribute("data-mic", "off");
  await button(page, "Resume").click();
  await expect(html).toHaveAttribute("data-mic", "on");
  await button(page, "Close Messages").click();
  await expect(html).toHaveAttribute("data-mic", "off");
  await expect(button(page, "End call")).toHaveCount(0);
});

test("denied permission and disconnects leave text available, promises survive the call", async ({
  page,
}) => {
  await begin(page);
  await start(page);
  await signal(page, "deny");
  await expect(page.getByText(/access was denied/)).toBeVisible();
  await button(page, "Dismiss").click();
  await start(page);
  await signal(page, "spoken", "I promise I will help. JustBetweenUs");
  await expect(page.locator("html")).toHaveAttribute(
    "data-speaking",
    /hold you/,
  );
  await signal(page, "finishReply");
  await signal(page, "offline");
  await expect(page.locator("html")).toHaveAttribute("data-mic", "off");
  await button(page, "Dismiss").click();
  const draft = page.getByLabel("Your reply");
  await draft.fill("Remember our call?");
  await draft.press("Enter");
  await expect(page.getByRole("log")).toContainText("what you promised");
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "JustBetweenUs",
  );
});

test("a remote-only voice never opens the microphone", async ({ page }) => {
  await begin(page, "remote");
  await button(page, "Call Mira").click();
  await button(page, "Start call").click();
  await expect(
    page.getByText(/Local English speech isn’t available/),
  ).toBeVisible();
  await expect(page.locator("html")).not.toHaveAttribute("data-mic", "on");
  await button(page, "Cancel").press("Enter");
  await expect(page.getByLabel("Your reply")).toBeEnabled();
});

test("only actual speech counts and the final five seconds close the microphone", async ({
  page,
}) => {
  await page.clock.install();
  const actions: object[] = [];
  let energy = 1;
  await page.route("**/api/play", async (route) => {
    if (route.request().method() === "POST") {
      const data = route.request().postDataJSON();
      actions.push(data);
      if (data.action === "voice") energy--;
    }
    await route.fulfill({
      json: {
        enabled: true,
        battery: {
          energy,
          available: false,
          canCall: energy > 0,
          canGenerate: false,
          retryAt: null,
        },
      },
    });
  });
  await begin(page);
  await start(page);
  await expect(page.getByText(/Ending soon/)).toBeVisible();
  await page.clock.fastForward(12_000);
  expect(actions).toEqual([]);
  await signal(page, "beginSpeech");
  await page.clock.runFor(2_100);
  await signal(page, "spoken", "Is the scarf still there? NotOnServer");
  await page.clock.runFor(3_600);
  await expect.poll(() => energy).toBe(0);
  await expect(page.locator("html")).toHaveAttribute("data-mic", "off");
  await expect.poll(() => actions.length).toBe(2);
  expect(actions).toMatchObject([{ action: "voice" }, { action: "end" }]);
  expect(JSON.stringify(actions)).not.toContain("NotOnServer");
});

test("mic checks, interim captions and split phrases produce one private answer", async ({
  page,
}) => {
  await begin(page);
  await start(page);
  const html = page.locator("html");
  await button(page, "Live captions").click();
  await signal(page, "spoken", "Hey Myra, can you hear me?");
  await expect(html).toHaveAttribute("data-speaking", /i can hear you/);
  await signal(page, "finishReply");
  await signal(page, "fragment", "your oven");
  await expect(
    page.getByRole("status").filter({ hasText: "your oven" }),
  ).toBeVisible();
  await expect(html).toHaveAttribute("data-mic", "on");
  await signal(page, "fragment", "your open mike.");
  await expect(html).toHaveAttribute("data-speaking", stories[0].confession);
  await signal(page, "finishReply");
  await expect(page.getByText("Mira opened up")).toBeVisible();
  const saves = await page.evaluate(() => JSON.stringify(localStorage));
  for (const fragment of ["oven", "open mike", "Myra"])
    expect(saves).not.toContain(fragment);
});

test("a supporting friend can answer a call without text or a second reply after mute", async ({
  page,
}) => {
  await begin(page);
  await button(page, "Sol").click();
  await start(page, "Sol");
  await signal(page, "spoken", "What happened to Mira?");
  await expect(page.locator("html")).toHaveAttribute(
    "data-speaking",
    /group shot/,
  );
  await signal(page, "finishReply");
  await signal(page, "spoken", "tell me more");
  await button(page, "Mute").click();
  await button(page, "Unmute").click();
  await signal(page, "spoken", "tell me more");
  await expect(page.locator("html")).toHaveAttribute("data-speaking", /scarf/);
  await button(page, "End call").click();
  await expect(page.getByRole("log")).not.toContainText("group shot");
});

test("accepting an invitation on a call keeps the win after reloading", async ({
  page,
}) => {
  await begin(page);
  await start(page);
  await signal(page, "spoken", "I am here for you");
  await expect(page.locator("html")).toHaveAttribute(
    "data-speaking",
    stories[0].invitation,
  );
  await signal(page, "finishReply");
  await signal(page, "spoken", "Yes, go ahead");
  await expect(page.locator("html")).toHaveAttribute(
    "data-speaking",
    stories[0].confession,
  );
  await signal(page, "finishReply");
  await expect(page.getByText("Mira opened up")).toBeVisible();
  await page.reload();
  await button(page, "Continue").click();
  await page
    .getByRole("button", { name: /Autosave/ })
    .first()
    .click();
  await expect(page.getByText("Mira opened up")).toBeVisible();
  await expect(page.getByRole("log")).not.toContainText("Yes, go ahead");
});
