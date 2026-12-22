import { DatabaseSync } from "node:sqlite";
import type { Battery } from "../src/energy.ts";

const minute = 60_000;
const day = 1_440 * minute;
export const deliveryWindow = 2 * minute;
const voiceTimeout = 30_000;
const cost = { chat: 5, generate: 10, voice: 1 };
type Action = keyof typeof cost;

export type Limits = {
  rpm: number;
  tpm: number;
  rpd: number;
  budget: number;
  sessions: number;
};
type Budgets = { player: Limits; project: Limits };

export function limits(env: Record<string, string> = {}): Budgets {
  function read(prefix: string, defaults: Limits) {
    for (const name of Object.keys(defaults) as (keyof Limits)[]) {
      const value = env[`GAME_${prefix}_${name.toUpperCase()}`];
      if (value === undefined) continue;
      const number = Number(value);
      // Invalid or disabled capacity must never open an unlimited service.
      defaults[name] = Number.isSafeInteger(number) && number > 0 ? number : 0;
    }
    return defaults;
  }
  return {
    player: read("PLAYER", {
      rpm: 24,
      tpm: 16_000,
      rpd: 400,
      budget: 500_000,
      sessions: 1,
    }),
    project: read("PROJECT", {
      rpm: 100,
      tpm: 64_000,
      rpd: 4_000,
      budget: 4_000_000,
      sessions: 12,
    }),
  };
}

type Entry = {
  owner: string;
  id: string;
  action: Action;
  at: number;
  input: number;
  spend: number;
  state: "reserved" | "ready" | "cancelled" | "paid";
  debt: number;
};

type Session = { owner: string; id: string; expires: number };

// Work units for the built-in dialogue engine. The reservation covers a
// bounded reply, then we replace it with the actual input and output counts.
export function tokens(text: string) {
  return text.match(/[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu)?.length ?? 0;
}

function estimate(action: Action, input: number) {
  const output = action === "generate" ? 720 : action === "chat" ? 240 : 0;
  return { input, spend: input + 2 * output };
}

function remaining(
  owner: string | null,
  limits: Limits,
  entries: Entry[],
  sessions: Session[],
  now: number,
) {
  const left = { ...limits };
  for (const entry of entries) {
    if (owner && entry.owner !== owner) continue;
    if (entry.at + minute > now) {
      left.rpm--;
      left.tpm -= entry.input;
    }
    if (entry.at + day > now) {
      left.rpd--;
      left.budget -= entry.spend;
    }
  }
  for (const session of sessions) {
    if (session.expires > now && (!owner || session.owner === owner))
      left.sessions--;
  }
  return left;
}

function ceiling(left: Limits, max: Limits) {
  return max.tpm ? Math.max(0, Math.floor((100 * left.tpm) / max.tpm)) : 0;
}

function snapshot(
  owner: string,
  entries: Entry[],
  sessions: Session[],
  budgets: Budgets,
  now: number,
) {
  const personal = remaining(owner, budgets.player, entries, sessions, now);
  const project = remaining(null, budgets.project, entries, sessions, now);
  const cap = Math.min(
    ceiling(personal, budgets.player),
    ceiling(project, budgets.project),
  );
  let balance = 100;
  let held = 0;
  let eligible = 0;
  for (const entry of entries) {
    if (entry.owner !== owner) continue;
    balance -= entry.debt;
    if (entry.at + minute <= now) eligible += entry.debt;
    if (entry.state === "reserved" || entry.state === "ready")
      held += cost[entry.action];
  }
  // A hold doesn't lower the refill baseline. Otherwise cancelling would
  // let a player reclaim more than the ceiling permits.
  const restore = Math.min(eligible, Math.max(0, cap - balance));
  const energy = Math.max(0, balance + restore - held);
  function fits(action: Action, input: number, session?: string) {
    if (energy < cost[action]) return false;
    const voice =
      action === "voice" &&
      !sessions.some(
        (s) =>
          s.owner === owner &&
          (!session || s.id === session) &&
          s.expires > now,
      );
    const work = estimate(action, input);
    // Keep headroom for one more chat when starting a new situation.
    const extra = action === "generate" ? 1 : 0;
    const reply = estimate("chat", 128);
    return [personal, project].every(
      (left) =>
        left.rpm >= 1 + extra &&
        left.rpd >= 1 + extra &&
        left.tpm >= work.input + extra * reply.input &&
        left.budget >= work.spend + extra * reply.spend &&
        (!voice || left.sessions > 0),
    );
  }
  const canRetry = [personal, project].every(
    (left) => left.rpm > 0 && left.rpd > 0,
  );
  return { energy, restore, fits, canRetry };
}

// All windows and server processes share one SQLite ledger. A row contains
// only counters, opaque IDs and timing. Neither chat nor audio is persisted.
export class BatteryBook {
  private db: DatabaseSync;
  private budgets: Budgets;
  private clock: () => number;

  constructor(file: string, budgets = limits(), clock = Date.now) {
    this.db = new DatabaseSync(file);
    this.budgets = budgets;
    this.clock = clock;
    this.db.exec(`
      PRAGMA busy_timeout=3000;
      CREATE TABLE IF NOT EXISTS usage (
        owner TEXT, id TEXT, action TEXT, at INTEGER,
        input INTEGER, spend INTEGER, state TEXT, debt INTEGER,
        PRIMARY KEY (owner, id)
      );
      CREATE TABLE IF NOT EXISTS voice (
        owner TEXT, id TEXT, expires INTEGER, PRIMARY KEY (owner, id)
      );
    `);
  }

  close() {
    this.db.close();
  }

  private transaction<T>(work: (now: number) => T) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = work(this.clock());
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  mergeGuest(guest: string, user: string) {
    this.transaction(() => {
      for (const table of ["usage", "voice"]) {
        this.db
          .prepare(`UPDATE OR IGNORE ${table} SET owner=? WHERE owner=?`)
          .run(user, guest);
        this.db.prepare(`DELETE FROM ${table} WHERE owner=?`).run(guest);
      }
    });
  }

  private current(owner: string, now: number) {
    this.db.prepare("DELETE FROM usage WHERE at<=? AND debt=0").run(now - day);
    this.db.prepare("DELETE FROM voice WHERE expires<=?").run(now);
    this.db
      .prepare(`UPDATE usage SET state='cancelled'
      WHERE state IN ('reserved','ready') AND at<=?`)
      .run(now - deliveryWindow);
    const entries = this.db
      .prepare("SELECT * FROM usage ORDER BY at")
      .all() as Entry[];
    const sessions = this.db.prepare("SELECT * FROM voice").all() as Session[];
    const view = (at: number) =>
      snapshot(owner, entries, sessions, this.budgets, at);
    const current = view(now);
    let credit = current.restore;
    for (const entry of entries) {
      if (!credit) break;
      if (entry.owner !== owner || !entry.debt || entry.at + minute > now)
        continue;
      const returned = Math.min(entry.debt, credit);
      this.db
        .prepare("UPDATE usage SET debt=debt-? WHERE owner=? AND id=?")
        .run(returned, owner, entry.id);
      credit -= returned;
    }
    return { ...current, view, entries };
  }

  status(owner: string): Battery {
    return this.transaction((now) => {
      const { energy, fits, view, entries } = this.current(owner, now);
      const available = fits("chat", 128);
      let retryAt: number | null = null;
      // Usage windows can only expire as time moves forward. Find the first
      // boundary at which all limits fit, assuming no additional activity.
      if (!available && entries.length) {
        const times = entries
          .flatMap(({ at }) => [at + minute, at + day])
          .filter((time) => time > now)
          .sort((a, b) => a - b);
        let low = 0;
        let high = times.length - 1;
        while (low <= high) {
          const mid = (low + high) >>> 1;
          const at = times[mid];
          if (at !== undefined && view(at).fits("chat", 128)) {
            retryAt = at;
            high = mid - 1;
          } else low = mid + 1;
        }
      }
      return {
        energy,
        available,
        retryAt,
        canGenerate: fits("generate", 512),
        canCall: fits("voice", 64),
      };
    });
  }

  reserve(
    owner: string,
    id: string,
    action: Action,
    input: number,
    session?: string,
  ) {
    return this.transaction((now) => {
      const { fits, entries } = this.current(owner, now);
      const previous = entries.find(
        (row) => row.owner === owner && row.id === id,
      );
      if (previous)
        return previous.action === action ? previous.state : "cancelled";
      if (!fits(action, input, session)) return "blocked";
      const { spend } = estimate(action, input);
      const speech = action === "voice";
      this.db
        .prepare("INSERT INTO usage VALUES(?,?,?,?,?,?,?,?)")
        .run(
          owner,
          id,
          action,
          now,
          input,
          spend,
          speech ? "paid" : "reserved",
          speech ? 1 : 0,
        );
      if (speech)
        this.db
          .prepare("INSERT OR REPLACE INTO voice VALUES(?,?,?)")
          .run(owner, session ?? id, now + voiceTimeout);
      return "started";
    });
  }

  // A rejected attempt used a request slot. The existing reservation still
  // covers the tokens and energy for the one reply we can deliver.
  retryChat(owner: string, id: string) {
    return this.transaction((now) => {
      if (!this.current(owner, now).canRetry) return false;
      const result = this.db
        .prepare(
          `INSERT OR IGNORE INTO usage (owner,id,action,at,input,spend,state,debt)
         SELECT owner,id || ':retry',action,?,0,0,'cancelled',0 FROM usage
         WHERE owner=? AND id=? AND action='chat' AND state='reserved'`,
        )
        .run(now, owner, id);
      return result.changes === 1;
    });
  }

  finish(owner: string, id: string, output: number, input?: number) {
    // Keep actual engine usage even when delivery fails or a local reply wins.
    const row = this.db
      .prepare(`UPDATE usage SET input=COALESCE(?,input),spend=COALESCE(?,input)+?,
      state=CASE WHEN state='reserved' THEN 'ready' ELSE state END
      WHERE owner=? AND id=? AND state IN ('reserved','cancelled') RETURNING state`)
      .get(input ?? null, input ?? null, 2 * output, owner, id);
    return row?.state === "ready";
  }

  settle(owner: string, id: string, action: "accept" | "cancel" | "end") {
    return this.transaction((now) => {
      if (action === "end") {
        this.db
          .prepare("DELETE FROM voice WHERE owner=? AND id=?")
          .run(owner, id);
        return true;
      }
      const { entries } = this.current(owner, now);
      const entry = entries.find((row) => row.owner === owner && row.id === id);
      if (!entry) return false;
      if (action === "cancel") {
        if (entry.state === "paid") return false;
        this.db
          .prepare("UPDATE usage SET state='cancelled' WHERE owner=? AND id=?")
          .run(owner, id);
        return true;
      }
      if (entry.state === "paid") return true;
      if (entry.state !== "ready") return false;
      this.db
        .prepare("UPDATE usage SET state='paid',debt=? WHERE owner=? AND id=?")
        .run(cost[entry.action], owner, id);
      return true;
    });
  }
}
