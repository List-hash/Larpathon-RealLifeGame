import { useEffect, useState } from "preact/hooks";
import { cloudToken, configureCloud } from "./cloud";
import type { Battery, ServiceStatus, Variation } from "./energy";
import type { handles } from "./friends";
import type { ChatRequest } from "./game";

const empty: Battery = {
  energy: 100,
  available: false,
  canGenerate: false,
  canCall: false,
  retryAt: null,
};

export { isVariation, newId } from "./energy";

type Action =
  | (ChatRequest & {
      id: string;
      contact: (typeof handles)[keyof typeof handles];
      variation?: Pick<Variation, "hint" | "opener">;
    })
  | { action: "generate"; id: string; night: string }
  | { action: "accept" | "cancel" | "end"; id: string }
  | { action: "voice"; id: string; session: string };

type PlayResult = ServiceStatus & { variation?: Variation };

let newest = 0;
let current: ServiceStatus = { enabled: false, battery: empty };
const changes = new EventTarget();
function publish(status: ServiceStatus) {
  current = status;
  changes.dispatchEvent(new Event("change"));
}

// Only the server owns the balance. Ignore stale status reads from previous accounts.
export async function play(
  action?: Action,
  signal?: AbortSignal,
  lookup?: string,
): Promise<PlayResult | undefined> {
  const seq = ++newest;
  const token = cloudToken();
  const headers = new Headers();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (action) headers.set("Content-Type", "application/json");
  const timeout = AbortSignal.timeout(lookup ? 1800 : 16000);
  try {
    const res = await fetch(
      `/api/play${lookup ? `?result=${encodeURIComponent(lookup)}` : ""}`,
      {
        method: action ? "POST" : "GET",
        headers,
        body: action && JSON.stringify(action),
        signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
        cache: "no-store",
        keepalive:
          !!action &&
          "action" in action &&
          ["accept", "cancel", "end"].includes(action.action),
      },
    );
    if (token !== cloudToken()) return;
    const result = (await res.json()) as PlayResult;
    if (
      seq === newest &&
      result.battery &&
      Number.isInteger(result.battery.energy) &&
      result.battery.energy >= 0 &&
      result.battery.energy <= 100
    ) {
      publish({
        enabled: result.enabled,
        gemini: result.gemini ?? current.gemini,
        issue: result.issue,
        cloud: result.cloud ?? current.cloud,
        battery: result.battery,
      });
      if (!action && !lookup) configureCloud(result.cloud);
    }
    if (res.ok) return result;
    // A failed chat is always resolved locally, even if the response body
    // contains dialogue. Preserve only the reason for the pause.
    if (action && "move" in action && result?.issue)
      return { ...current, issue: result.issue };
  } catch {
    if (seq === newest && !signal?.aborted && !lookup)
      publish({
        ...current,
        enabled: false,
        issue: "offline",
        battery: { ...empty, energy: current.battery.energy },
      });
  }
}

export async function settle(id: string, delivered: boolean) {
  const action = delivered ? "accept" : "cancel";
  const token = cloudToken();
  const result = await play({ action, id });
  if (!result && delivered && token === cloudToken())
    await play({ action, id });
  if ("BroadcastChannel" in window) {
    const channel = new BroadcastChannel("its-fine.energy");
    channel.postMessage("refresh");
    channel.close();
  }
}

export function useService() {
  const [service, setService] = useState(current);
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) void play();
    };
    const update = () => setService(current);
    const channel =
      "BroadcastChannel" in window
        ? new BroadcastChannel("its-fine.energy")
        : null;
    channel?.addEventListener("message", refresh);
    changes.addEventListener("change", update);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    const timer = setInterval(refresh, 15000);
    refresh();
    return () => {
      changes.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
      clearInterval(timer);
      channel?.close();
    };
  }, []);
  useEffect(() => {
    const at = service.battery.retryAt;
    if (!at || at <= Date.now()) return;
    const timer = setTimeout(
      () => void play(),
      Math.min(at - Date.now() + 100, 86400000),
    );
    return () => clearTimeout(timer);
  }, [service.battery.retryAt]);
  return service;
}
