import { type AppState, isAppState } from "./apps";
import { type ChatSave, isChatSave } from "./chat";
import { stories } from "./stories";
import { type Layout, validLayout } from "./windows";

export type Snapshot = {
  id: string;
  night: string;
  apps: AppState;
  layout?: Layout;
  chat?: ChatSave;
};
export type Save = Snapshot & { time: number; kind: "manual" | "auto" };

// Separate keys keep an autosave from overwriting a manual checkpoint or a different night.
const prefix = "its-fine.v1.";
const key = (s: Save) => `${prefix}${s.id}.${s.kind}`;

function valid(value: unknown): value is Save {
  if (!value || typeof value !== "object") return false;
  const s = value as Partial<Save>;
  return (
    typeof s.id === "string" &&
    (s.kind === "auto" || s.kind === "manual") &&
    typeof s.time === "number" &&
    Number.isFinite(new Date(s.time).valueOf()) &&
    stories.some((story) => story.id === s.night) &&
    isAppState(s.apps) &&
    (s.layout === undefined || validLayout(s.layout)) &&
    (s.chat === undefined || isChatSave(s.chat))
  );
}

export function loadSaves() {
  const saves: Save[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const name = localStorage.key(i);
      if (!name?.startsWith(prefix)) continue;
      try {
        const value: unknown = JSON.parse(localStorage.getItem(name) ?? "null");
        if (valid(value) && name === key(value)) saves.push(value);
      } catch {
        // An unreadable record must not hide the other playthroughs.
      }
    }
  } catch {
    // Private browsing may block access to storage.
  }
  return saves.sort((a, b) => b.time - a.time);
}

export function saveGame(snapshot: Snapshot, kind: Save["kind"]) {
  const save = { ...snapshot, time: Date.now(), kind };
  try {
    localStorage.setItem(key(save), JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

export function removeSave(save: Save) {
  try {
    localStorage.removeItem(key(save));
    return true;
  } catch {
    return false;
  }
}
