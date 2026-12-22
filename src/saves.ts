import { type AppState, isAppState } from "./apps";
import { type ChatSave, isChatSave } from "./chat";
import { isVariation, newId, type Variation } from "./energy";
import { stories } from "./stories";
import { type Layout, validLayout } from "./windows";

export type Snapshot = {
  id: string;
  night: string;
  variation?: Variation;
  apps: AppState;
  layout?: Layout;
  chat?: ChatSave;
};
export type Save = Snapshot & {
  time: number;
  kind: "manual" | "auto";
  sync?: Sync;
};
type Sync = {
  revision: number;
  change: string;
  pending?: boolean;
  deleted?: boolean;
  copy?: boolean;
};

// Keep existing guest keys. A cloud record and its pending operation share one
// storage write, so a failed checkpoint can't discard the previous revision.
const guest = "its-fine.v1.";
let prefix = guest;
let queue: (() => void) | undefined;
const key = (s: Pick<Save, "id" | "kind">, scope = prefix) =>
  `${scope}${s.id}.${s.kind}`;

export function validSave(value: unknown): value is Save {
  if (!value || typeof value !== "object") return false;
  const s = value as Partial<Save>;
  return (
    typeof s.id === "string" &&
    /^[a-zA-Z0-9_-]{1,128}$/.test(s.id) &&
    (s.kind === "auto" || s.kind === "manual") &&
    typeof s.time === "number" &&
    Number.isFinite(new Date(s.time).valueOf()) &&
    stories.some((story) => story.id === s.night) &&
    (s.variation === undefined || isVariation(s.variation)) &&
    isAppState(s.apps) &&
    (s.layout === undefined || validLayout(s.layout)) &&
    (s.chat === undefined || isChatSave(s.chat))
  );
}

// Explicitly select game data. No session, battery, or sync fields go in a snapshot.
export function gameData({
  id,
  night,
  variation,
  apps,
  layout,
  chat,
}: Snapshot): Snapshot {
  return { id, night, variation, apps, layout, chat };
}

function read(name: string, scope: string) {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(name) ?? "null");
    if (!validSave(value) || name !== key(value, scope)) return;
    if (scope === guest) return { ...value, sync: undefined };
    const sync = value.sync;
    if (
      sync &&
      Number.isSafeInteger(sync.revision) &&
      sync.revision >= 0 &&
      typeof sync.change === "string" &&
      /^[a-zA-Z0-9_-]{1,128}$/.test(sync.change)
    )
      return value;
  } catch {
    // An unreadable record must not hide the other playthroughs.
  }
}

export function cached(save: Pick<Save, "id" | "kind">) {
  return read(key(save), prefix);
}

export function records(scope = prefix) {
  const saves: Save[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const name = localStorage.key(i);
      if (!name?.startsWith(scope)) continue;
      const save = read(name, scope);
      if (save) saves.push(save);
    }
  } catch {
    // Private browsing may block access to storage.
  }
  return saves.sort((a, b) => b.time - a.time);
}

export function guestSaves() {
  return records(guest);
}

export function loadSaves() {
  return records().filter((save) => !save.sync?.deleted);
}

export function saveLocation(save?: Save) {
  if (!queue) return "Saved on this device";
  const where =
    save?.sync?.pending !== false
      ? "Saved on this device · Sync pending"
      : "Saved to cloud";
  return save?.sync?.copy ? `${where} · Conflict copy` : where;
}

// An active conversation keeps its base revisions even when another device
// updates the cached rows. Following a fork, route future edits to that copy.
let active:
  | {
      original: string;
      id: string;
      auto: number;
      manual: number;
      copy?: boolean;
    }
  | undefined;

export function useSaveAccount(scope?: string, enqueue?: () => void) {
  prefix = scope ? `its-fine.cloud.${scope}.` : guest;
  queue = enqueue;
  active = undefined;
}

export function trackPlaythrough(id: string) {
  const auto = cached({ id, kind: "auto" })?.sync;
  active = {
    original: id,
    id,
    auto: auto?.revision ?? 0,
    manual: cached({ id, kind: "manual" })?.sync?.revision ?? 0,
    copy: auto?.copy,
  };
}

export function storeRecord(save: Save) {
  localStorage.setItem(key(save), JSON.stringify(save));
}

export function forgetRecord(save: Save) {
  localStorage.removeItem(key(save));
}

export function acceptUpload(sent: Save, confirmed: Save) {
  const latest = cached(sent);
  if (
    !latest?.sync ||
    !confirmed.sync ||
    latest.sync.revision !== sent.sync?.revision
  )
    return;
  const revision = confirmed.sync.revision;
  // Keep edits and deletions made while the request was in flight.
  if (latest.sync.change === sent.sync.change && !latest.sync.deleted)
    storeRecord(confirmed);
  else storeRecord({ ...latest, sync: { ...latest.sync, revision } });
  if (active?.id === sent.id) active[sent.kind] = revision;
}

export function forkRecord(save: Save) {
  const id = newId();
  // Save the new branch before replacing either old checkpoint.
  for (const kind of ["auto", "manual"] as const) {
    const local = cached({ id: save.id, kind });
    if (!local?.sync?.pending || local.sync.deleted) continue;
    storeRecord({
      ...local,
      id,
      sync: { revision: 0, change: newId(), pending: true, copy: true },
    });
    forgetRecord(local);
  }
  if (active?.id === save.id)
    active = { original: active.original, id, auto: 0, manual: 0, copy: true };
}

export function copyGuests(selected: Save[]) {
  if (!queue) return false;
  const ids = new Map<string, string>();
  try {
    for (const save of selected) {
      const id = ids.get(save.id) ?? newId();
      ids.set(save.id, id);
      storeRecord({
        ...gameData(save),
        id,
        time: save.time,
        kind: save.kind,
        sync: { revision: 0, pending: true, change: newId() },
      });
    }
    queue();
    return true;
  } catch {
    return false;
  }
}

export function saveGame(snapshot: Snapshot, kind: Save["kind"]) {
  const run = active?.original === snapshot.id ? active : undefined;
  const id = run?.id ?? snapshot.id;
  const save: Save = { ...gameData(snapshot), id, time: Date.now(), kind };
  try {
    if (queue)
      save.sync = {
        revision: run?.[kind] ?? cached(save)?.sync?.revision ?? 0,
        change: newId(),
        pending: true,
        copy: run?.copy,
      };
    storeRecord(save);
    queue?.();
    return true;
  } catch {
    return false;
  }
}

export function removeSave(save: Save) {
  try {
    if (queue && save.sync) {
      storeRecord({
        ...save,
        sync: { ...save.sync, pending: true, deleted: true },
      });
      queue();
    } else forgetRecord(save);
    return true;
  } catch {
    return false;
  }
}
