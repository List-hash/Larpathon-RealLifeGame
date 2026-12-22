import {
  acceptUpload,
  cached,
  forgetRecord,
  forkRecord,
  gameData,
  records,
  type Save,
  type Snapshot,
  storeRecord,
  validSave,
} from "./saves";

type Request = (
  query: string,
  method?: string,
  body?: object,
) => Promise<{ rows: Row[]; total: number }>;
type Row = {
  owner_id: string;
  playthrough_id: string;
  kind: Save["kind"];
  revision: number;
  updated_at: string;
  change_id: string;
  snapshot: Snapshot & { version: number; copy?: boolean };
};

function decode(row: Row, owner: string): Save {
  const data = row?.snapshot;
  const candidate = {
    ...data,
    time: Date.parse(row?.updated_at),
    kind: row?.kind,
  };
  if (
    !validSave(candidate) ||
    data.version !== 1 ||
    candidate.id !== row.playthrough_id ||
    row.owner_id !== owner ||
    !Number.isSafeInteger(row.revision) ||
    row.revision < 1 ||
    typeof row.change_id !== "string" ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(row.change_id)
  )
    throw new Error("Unsupported save");
  return {
    ...gameData(candidate),
    time: candidate.time,
    kind: candidate.kind,
    sync: {
      revision: row.revision,
      change: row.change_id,
      pending: false,
      copy: data.copy === true,
    },
  };
}

// Each PATCH or DELETE includes the revision we edited in the database
// predicate. A racing change matches zero rows and can never be overwritten.
async function upload(send: Request, owner: string, save: Save) {
  const sync = save.sync;
  if (!sync?.pending) return false;
  const item = `owner_id=eq.${owner}&playthrough_id=eq.${save.id}&kind=eq.${save.kind}`;
  const match = `${item}&revision=eq.${sync.revision}`;
  if (sync.deleted) {
    const target = sync.revision
      ? match
      : `${item}&change_id=eq.${sync.change}`;
    const { rows: deleted } = await send(target, "DELETE");
    if (!cached(save)?.sync?.deleted) return false;
    if (!deleted.length) {
      const {
        rows: [remote],
      } = await send(item);
      if (remote) {
        if (cached(save)?.sync?.deleted) storeRecord(decode(remote, owner));
        return true;
      }
    }
    forgetRecord(save);
    return false;
  }
  const update = {
    change_id: sync.change,
    snapshot: { version: 1, ...gameData(save), copy: sync.copy },
  };
  const response = sync.revision
    ? await send(match, "PATCH", update)
    : await send("", "POST", {
        ...update,
        owner_id: owner,
        playthrough_id: save.id,
        kind: save.kind,
      });
  const [written] = response.rows;
  if (written) {
    const result = decode(written, owner);
    if (
      result.sync?.change !== sync.change ||
      result.id !== save.id ||
      result.kind !== save.kind
    )
      throw new Error("Unexpected save confirmation");
    acceptUpload(save, result);
    return false;
  }
  const {
    rows: [row],
  } = await send(item);
  const remote = row && decode(row, owner);
  // The server may have committed a request just before the connection dropped.
  if (remote?.sync?.change === sync.change) {
    acceptUpload(save, remote);
    return false;
  }
  const local = cached(save);
  if (
    !local?.sync?.pending ||
    local.sync.deleted ||
    local.sync.revision !== sync.revision
  )
    return false;
  forkRecord(local);
  if (remote) storeRecord(remote);
  return true;
}

async function download(send: Request, owner: string) {
  const old = records().filter((s) => !s.sync?.pending);
  const seen = new Set<string>();
  let offset = 0;
  for (;;) {
    const { rows: page, total } = await send(
      `owner_id=eq.${owner}&order=playthrough_id.asc,kind.asc&offset=${offset}&limit=100`,
    );
    for (const row of page) {
      if (!row || row.owner_id !== owner) continue;
      let remote: Save;
      try {
        remote = decode(row, owner);
      } catch {
        // Keep a readable cached copy and keep listing the other saves when
        // another device has written a newer schema or a malformed snapshot.
        seen.add(`${row.playthrough_id}.${row.kind}`);
        continue;
      }
      seen.add(`${remote.id}.${remote.kind}`);
      const local = cached(remote)?.sync;
      if (!local || (!local.pending && local.revision < row.revision))
        storeRecord(remote);
    }
    offset += page.length;
    if (
      page.length === 0 ||
      (Number.isFinite(total) ? offset >= total : page.length < 100)
    )
      break;
  }
  // Only prune an unchanged clean cache entry after reading the entire list.
  for (const save of old) {
    const latest = cached(save)?.sync;
    if (
      !seen.has(`${save.id}.${save.kind}`) &&
      !latest?.pending &&
      latest?.change === save.sync?.change
    )
      forgetRecord(save);
  }
}

export async function synchronize(
  request: (query: string, method: string, body?: object) => Promise<Response>,
  owner: string,
  refresh: boolean,
  isCurrent: () => boolean,
) {
  const send: Request = async (query, method = "GET", body) => {
    if (!isCurrent()) throw new Error("Signed out");
    const response = await request(query, method, body);
    const duplicate = method === "POST" && response.status === 409;
    if (!response.ok && !duplicate) throw new Error("Cloud request failed");
    const rows: unknown = duplicate ? [] : await response.json();
    if (!isCurrent() || !Array.isArray(rows))
      throw new Error("Invalid save response");
    return {
      rows,
      total: Number(response.headers.get("Content-Range")?.split("/")[1]),
    };
  };
  let conflict = false;
  // Upload the oldest edits first. Read the current value again after each
  // await, since an earlier conflict can move both checkpoints to a new id.
  for (const save of records().reverse()) {
    const current = cached(save);
    if (current?.sync?.pending && (await upload(send, owner, current)))
      conflict = true;
  }
  if (conflict) {
    for (const copy of records().reverse()) {
      if (copy.sync?.pending && copy.sync.copy) await upload(send, owner, copy);
    }
  }
  if (refresh || conflict) await download(send, owner);
  return conflict;
}
