import { synchronize } from "./cloud-sync";
import type { ServiceStatus } from "./energy";
import { records, useSaveAccount } from "./saves";

type Session = {
  owner: string;
  email: string;
  access: string;
  refresh: string;
  expires: number;
};
type Listener = (event: "account" | "saves" | "conflict") => void;
const listeners = new Set<Listener>();
let project: ServiceStatus["cloud"];
let session: Session | undefined;
let timer: number | undefined;
let retry = false;
let syncing = Promise.resolve(false);

export function subscribeCloud(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notify(event: Parameters<Listener>[0]) {
  for (const listener of listeners) listener(event);
}

export const cloudToken = () => session?.access;
export const signedIn = () => !!session;
export const emailAddress = () => session?.email;
export const cloudAvailable = () => !!project;
export const pendingCount = () =>
  session ? records().filter((s) => s.sync?.pending).length : 0;

const sessionKey = () => `its-fine.session.${project?.url}`;
function loadSession(): Session | undefined {
  try {
    const value = JSON.parse(localStorage.getItem(sessionKey()) ?? "null");
    if (
      value &&
      typeof value.owner === "string" &&
      /^[\da-f-]{36}$/i.test(value.owner) &&
      typeof value.email === "string" &&
      typeof value.access === "string" &&
      typeof value.refresh === "string" &&
      Number.isFinite(value.expires)
    )
      return value;
  } catch {
    // A browser that blocks storage can still play as a guest.
  }
}

function queueUpload() {
  clearTimeout(timer);
  timer = window.setTimeout(() => void schedule(false), 850);
}

function switchAccount(next?: Session) {
  clearTimeout(timer);
  retry = false;
  session = next;
  if (next && project)
    useSaveAccount(`${project.url}.${next.owner}`, queueUpload);
  else useSaveAccount();
  notify("account");
  if (next) void syncCloud();
}

function restoreSession() {
  if (!project) return;
  const saved = loadSession();
  if (saved?.owner !== session?.owner) switchAccount(saved);
  else if (saved && session) Object.assign(session, saved);
}

function reconnect() {
  if (session && !document.hidden) void syncCloud();
}

export function configureCloud(config: ServiceStatus["cloud"]) {
  if (project?.url === config?.url && project?.key === config?.key) return;
  if (!project && config) {
    window.addEventListener("storage", storageChanged);
    window.addEventListener("online", reconnect);
    window.addEventListener("focus", reconnect);
    document.addEventListener("visibilitychange", reconnect);
  }
  project = config;
  if (session) switchAccount();
  restoreSession();
  notify("saves");
}

function storageChanged(event: StorageEvent) {
  if (event.key === sessionKey() || event.key === null) restoreSession();
}

function request(path: string, method: string, body?: object, token?: string) {
  if (!project) throw new Error("Cloud saves unavailable");
  return fetch(project.url + path, {
    method,
    headers: {
      apikey: project.key,
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body && { "Content-Type": "application/json" }),
      ...(path.startsWith("/rest/") && {
        Prefer: method === "GET" ? "count=exact" : "return=representation",
      }),
    },
    body: body && JSON.stringify(body),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
}

export async function sendCode(email: string) {
  const response = await request("/auth/v1/otp", "POST", {
    email,
    create_user: true,
  });
  if (!response.ok) throw new Error("Code unavailable");
}

async function parseSession(response: Response): Promise<Session> {
  if (!response.ok) throw new Error("Sign-in failed");
  const data = await response.json();
  if (
    !data.user ||
    typeof data.user.id !== "string" ||
    !/^[\da-f-]{36}$/i.test(data.user.id) ||
    typeof data.user.email !== "string" ||
    typeof data.access_token !== "string" ||
    typeof data.refresh_token !== "string" ||
    !Number.isFinite(data.expires_in)
  )
    throw new Error("Invalid session");
  return {
    owner: data.user.id,
    email: data.user.email,
    access: data.access_token,
    refresh: data.refresh_token,
    expires: Date.now() + data.expires_in * 1000,
  };
}

export async function signIn(email: string, token: string) {
  const target = project;
  const next = await parseSession(
    await request("/auth/v1/verify", "POST", { email, token, type: "email" }),
  );
  if (target !== project || session) return;
  localStorage.setItem(sessionKey(), JSON.stringify(next));
  switchAccount(next);
}

export function signOut() {
  const current = session;
  if (!current) return;
  localStorage.removeItem(sessionKey());
  switchAccount();
  void request(
    "/auth/v1/logout?scope=local",
    "POST",
    undefined,
    current.access,
  ).catch(() => {});
}

async function refreshToken(current: Session) {
  const response = await request(
    "/auth/v1/token?grant_type=refresh_token",
    "POST",
    { refresh_token: current.refresh },
  );
  if (session !== current) return;
  if (response.status === 400 || response.status === 401) {
    signOut();
    return;
  }
  const next = await parseSession(response);
  if (session !== current || current.owner !== next.owner) return;
  localStorage.setItem(sessionKey(), JSON.stringify(next));
  Object.assign(current, next);
}

async function run(current: Session, refresh: boolean) {
  if (current !== session) return false;
  const isCurrent = () => current === session;
  try {
    // A different tab may have rotated this refresh token while we waited.
    restoreSession();
    if (!isCurrent()) return false;
    if (current.expires < Date.now() + 90_000) await refreshToken(current);
    if (!isCurrent()) return false;
    const conflict = await synchronize(
      (query, method, body) =>
        request(`/rest/v1/game_saves?${query}`, method, body, current.access),
      current.owner,
      refresh,
      isCurrent,
    );
    if (!isCurrent()) return false;
    retry = false;
    notify(conflict ? "conflict" : "saves");
    return pendingCount() === 0;
  } catch {
    if (isCurrent()) {
      retry = true;
      notify("saves");
    }
    return false;
  }
}

// Coalesce typing, serialize revisions and token rotation across browser tabs,
// and never follow a queued write from one account into the next.
function schedule(refresh: boolean) {
  const current = session;
  if (!current) return Promise.resolve(false);
  const sync = () => run(current, refresh);
  syncing = syncing
    .then(() =>
      navigator.locks ? navigator.locks.request(sessionKey(), sync) : sync(),
    )
    .catch(() => false);
  return syncing;
}

export function syncCloud() {
  clearTimeout(timer);
  return schedule(true);
}

if (typeof window !== "undefined") {
  window.setInterval(() => {
    if (
      session &&
      navigator.onLine &&
      (retry || session.expires < Date.now() + 90_000)
    )
      void syncCloud();
  }, 45_000);
}
