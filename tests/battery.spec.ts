import { expect, test } from "@playwright/test";
import { BatteryBook, deliveryWindow, limits } from "../server/battery";

const minute = 60_000;
const player = "player";

test("a retry needs a pending chat and a request slot, with no extra energy hold", () => {
  const book = new BatteryBook(":memory:", limits({ GAME_PROJECT_RPM: "3" }));
  try {
    expect(book.reserve(player, "first", "chat", 200)).toBe("started");
    expect(book.retryChat(player, "first")).toBe(true);
    expect(book.retryChat(player, "first")).toBe(false);
    expect(book.status(player).energy).toBe(95);
    expect(book.settle(player, "first", "cancel")).toBe(true);
    expect(book.status(player).energy).toBe(100);
    expect(book.reserve(player, "second", "chat", 200)).toBe("started");
    expect(book.retryChat(player, "second")).toBe(false);
    expect(book.status(player).available).toBe(false);
  } finally {
    book.close();
  }
});

function receive(book: BatteryBook, id: string, input: number, owner = player) {
  expect(book.reserve(owner, id, "chat", input)).toBe("started");
  book.finish(owner, id, 2);
  expect(book.settle(owner, id, "accept")).toBe(true);
}

test("the last five points can only be reserved once across windows and restarts", () => {
  let now = 100;
  const path = test.info().outputPath("windows.sqlite");
  const first = new BatteryBook(path, limits(), () => now);
  const other = new BatteryBook(path, limits(), () => now);
  for (let i = 0; i < 19; i++) receive(first, `chat-${i}`, 10);
  expect(first.status(player).energy).toBe(5);
  expect(first.reserve(player, "held", "chat", 10)).toBe("started");
  expect(other.reserve(player, "concurrent", "chat", 10)).toBe("blocked");
  expect(other.status(player)).toMatchObject({
    energy: 0,
    available: false,
    canGenerate: false,
    canCall: false,
  });
  first.finish(player, "held", 20);
  first.close();
  expect(other.settle(player, "held", "accept")).toBe(true);
  expect(other.settle(player, "held", "accept")).toBe(true);
  expect(other.status(player).retryAt).toBe(now + minute);
  other.close();
  const reopened = new BatteryBook(path, limits(), () => now);
  expect(reopened.status(player).energy).toBe(0);
  now += minute;
  expect(reopened.status(player).energy).toBe(100);
  reopened.close();
});

test("40 eligible points return as 25 and 15 as separate player and shared caps recover", () => {
  let now = 0;
  const path = test.info().outputPath("recharge.sqlite");
  const caps = limits({ GAME_PLAYER_TPM: "1000", GAME_PROJECT_TPM: "2000" });
  const open = () => new BatteryBook(path, caps, () => now);
  const book = open();
  for (let i = 0; i < 8; i++) receive(book, `early-${i}`, 1);
  now = 10_000;
  receive(book, "temporary", 500, "someone");
  now = 20_000;
  for (let i = 0; i < 12; i++) receive(book, `recent-${i}`, i === 0 ? 180 : 20);
  receive(book, "shared", 600, "someone-else");
  expect(book.status(player).energy).toBe(0);
  now = minute;
  expect(book.status(player).energy).toBe(25);
  expect(book.status(player).energy).toBe(25);
  book.close();
  const restart = open();
  expect(restart.status(player).energy).toBe(25);
  now += 10_000;
  expect(restart.status(player).energy).toBe(40);
  expect(restart.status(player).energy).toBe(40);
  now += 10_000;
  expect(restart.status(player).energy).toBe(100);
  restart.close();
});

test("the personal token cap can delay returns and shared capacity never drains energy", () => {
  let now = 0;
  const book = new BatteryBook(
    ":memory:",
    limits({ GAME_PLAYER_TPM: "1000", GAME_PROJECT_TPM: "4000" }),
    () => now,
  );
  receive(book, "first", 100);
  now = 10_000;
  receive(book, "later", 900);
  now = minute;
  expect(book.status(player)).toMatchObject({
    energy: 90,
    available: false,
    retryAt: minute + 10_000,
  });
  now += 10_000;
  expect(book.status(player).energy).toBe(100);
  for (let i = 0; i < 4; i++) receive(book, "turn", 1000, `friend-${i}`);
  expect(book.status(player)).toMatchObject({
    energy: 100,
    available: false,
    canCall: false,
  });
  book.close();
});

test("a daily request cap keeps live replies paused even after all energy returns", () => {
  let now = 0;
  const book = new BatteryBook(
    ":memory:",
    limits({ GAME_PROJECT_RPD: "1" }),
    () => now,
  );
  expect(book.status(player).canGenerate).toBe(false);
  receive(book, "turn", 10);
  now = minute;
  expect(book.status(player)).toMatchObject({
    energy: 100,
    available: false,
    retryAt: 86_400_000,
  });
  expect(book.status("someone")).toMatchObject({
    energy: 100,
    available: false,
  });
  now = 86_400_000;
  expect(book.status(player).available).toBe(true);
  book.close();
});

test("failed and stale delivery release holds while counting engine work", () => {
  let now = 0;
  const book = new BatteryBook(
    ":memory:",
    limits({ GAME_PLAYER_BUDGET: "1300" }),
    () => now,
  );
  expect(book.reserve(player, "late", "chat", 100)).toBe("started");
  expect(book.settle(player, "late", "cancel")).toBe(true);
  book.finish(player, "late", 100);
  expect(book.settle(player, "late", "accept")).toBe(false);
  expect(book.status(player).energy).toBe(100);
  expect(book.reserve(player, "abandoned", "chat", 100)).toBe("started");
  book.finish(player, "abandoned", 180);
  expect(book.status(player)).toMatchObject({ energy: 95, available: false });
  now = deliveryWindow;
  expect(book.settle(player, "abandoned", "accept")).toBe(false);
  expect(book.status(player)).toMatchObject({ energy: 100, available: false });
  book.close();
});

test("voice charges each speech segment once and releases session slots", () => {
  let now = 0;
  const book = new BatteryBook(
    ":memory:",
    limits({ GAME_PROJECT_SESSIONS: "1" }),
    () => now,
  );
  const talk = (id: string, session: string) =>
    book.reserve(player, id, "voice", 64, session);
  expect(talk("1", "A")).toBe("started");
  expect(talk("1", "A")).toBe("paid");
  expect(talk("2", "B")).toBe("blocked");
  expect(book.status("friend").canCall).toBe(false);
  expect(talk("3", "A")).toBe("started");
  expect(book.status(player).energy).toBe(98);
  book.settle(player, "A", "end");
  expect(book.status("friend").canCall).toBe(true);
  expect(talk("4", "B")).toBe("started");
  now = 31_000;
  expect(book.status("friend").canCall).toBe(true);
  expect(book.status(player).energy).toBe(97);
  book.close();
});

test("unverified capacity pauses work and does not promise a refill time", () => {
  const book = new BatteryBook(
    ":memory:",
    limits({ GAME_PROJECT_TPM: "unavailable" }),
  );
  expect(book.status(player)).toEqual({
    energy: 100,
    available: false,
    canGenerate: false,
    canCall: false,
    retryAt: null,
  });
  expect(book.reserve(player, "a", "chat", 1)).toBe("blocked");
  book.close();
});
