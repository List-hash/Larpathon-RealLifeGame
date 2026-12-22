export type Battery = {
  energy: number;
  available: boolean;
  canGenerate: boolean;
  canCall: boolean;
  retryAt: number | null;
};

export type LiveIssue =
  | "key"
  | "access"
  | "billing"
  | "model"
  | "quota"
  | "busy"
  | "timeout"
  | "connection"
  | "invalid"
  | "request"
  | "capacity"
  | "offline";

export type ServiceStatus = {
  enabled: boolean;
  gemini?: boolean;
  issue?: LiveIssue;
  battery: Battery;
  cloud?: { url: string; key: string };
};

export type Variation = {
  opener: string;
  hint: string;
  invitation: string;
  confession: string;
};

export function newId() {
  return (
    crypto.randomUUID?.() ??
    crypto.getRandomValues(new Uint32Array(4)).join("-")
  );
}
export function isVariation(value: unknown): value is Variation {
  if (!value || typeof value !== "object") return false;
  return (["opener", "hint", "invitation", "confession"] as const).every(
    (k) => {
      const s = (value as Variation)[k];
      return typeof s === "string" && s.trim().length > 0 && s.length <= 600;
    },
  );
}
