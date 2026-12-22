import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Clock3,
  FileText,
  FolderOpen,
  Grid2X2,
  List,
  PanelsTopLeft,
  Trash2,
} from "lucide-preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import type { AppProps } from "./apps";
import { newId } from "./energy";
import { FolderPicker, NameDialog, Prompt } from "./file-dialogs";
import {
  type Address,
  type FileItem,
  type Folder,
  fileView,
  folderName,
  folders,
  initialFiles,
  initialView,
  type Location,
  locations,
  parent,
  photos,
  remember,
  uniqueName,
  type View,
} from "./library";
import { PhotoViewer } from "./photos";
import { Picture } from "./picture";

type Panel = "Files" | "Files 2" | "Photos";
type Command = "Copy" | "Move" | "Rename" | "Properties";

function contents(files: FileItem[], view: View, recent: string[]) {
  const { folder, query, sort } = view;
  const search = query.trim().toLowerCase();
  const order = (file: FileItem) => {
    const at = recent.indexOf(file.id);
    return at < 0 ? Infinity : at;
  };
  return files
    .filter((file) => {
      if (folder === "Recycle Bin" ? !file.deleted : file.deleted) return false;
      if (search) return file.name.toLowerCase().includes(search);
      if (folder === "Recent files") return recent.includes(file.id);
      return folder === "Recycle Bin" || file.folder === folder;
    })
    .sort((a, b) => {
      if (sort === "Recently opened" || folder === "Recent files") {
        const diff = order(a) - order(b);
        if (diff) return diff;
      }
      if (sort === "Type" && !!a.photo !== !!b.photo) return a.photo ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}

function address({ folder, query, item }: Address): Address {
  return { folder, query, item };
}

export function Files({
  story,
  state,
  onChange,
  open,
  panel,
}: AppProps & { panel: Panel }) {
  const view = fileView(state, panel);
  const { folder, item, past, future, query, list, sort } = view;
  const files = state.disk ?? initialFiles(story);
  const file = files.find((f) => f.id === item);
  const rows = contents(files, view, state.recent ?? []);
  const [marked, mark] = useState<string[]>([]);
  const selected = file ? [file] : rows.filter((f) => marked.includes(f.id));
  const [first] = selected;
  const [command, ask] = useState<Command | null>(null);
  const [destination, choose] = useState<Folder>("Documents");
  const [notice, notify] = useState("");
  const directory = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const previous = useRef(item);
  const bin = folder === "Recycle Bin";
  const up = parent[folder];
  const child = folders.find((key) => parent[key] === folder);
  const title = folderName(story, folder);
  const metadata = first?.photo ? photos(story)[first.photo] : null;

  useLayoutEffect(() => {
    if (previous.current === item) return;
    if (item) back.current?.focus();
    else {
      const buttons =
        directory.current?.querySelectorAll<HTMLButtonElement>("[data-file]");
      const target = Array.from(buttons ?? []).find(
        (el) => el.dataset.file === previous.current,
      );
      target?.focus();
    }
    previous.current = item;
  }, [item]);

  function update(
    change: Partial<View>,
    disk?: FileItem[],
    recent = state.recent,
  ) {
    onChange({
      ...state,
      disk: disk ?? state.disk,
      recent,
      views: { ...state.views, [panel]: { ...view, ...change } },
    });
  }

  function visit(next: Address, direction?: "back" | "forward" | "step") {
    mark([]);
    notify("");
    const from = address(view);
    const last =
      direction === "back"
        ? past.slice(0, -1)
        : direction === "step"
          ? past
          : [...past, from].slice(-50);
    const ahead =
      direction === "back"
        ? [...future, from].slice(-50)
        : direction === "forward"
          ? future.slice(0, -1)
          : [];
    update(
      {
        ...address(next),
        zoom: 100,
        rotation: 0,
        comparing: false,
        past: last,
        future: ahead,
      },
      undefined,
      next.item ? remember(state, next.item) : state.recent,
    );
  }

  function folderAt(key: Location) {
    visit({ folder: key, query: "" });
  }

  function showItem(entry: FileItem) {
    visit({ folder, query, item: entry.id });
  }

  function step(direction: number) {
    const pictures = files.filter((entry) => entry.photo && !entry.deleted);
    if (!pictures.length) return;
    const index = pictures.findIndex((entry) => entry.id === item);
    const next =
      pictures[
        index < 0 ? 0 : (index + direction + pictures.length) % pictures.length
      ];
    if (next) visit({ folder: next.folder, query: "", item: next.id }, "step");
  }

  function separate(target: Panel) {
    const next =
      target === "Photos"
        ? { ...view, past: [], future: [] }
        : { ...initialView, folder, query };
    onChange({ ...state, views: { ...state.views, [target]: next } });
    open(target);
  }

  function execute(action: "Copy" | "Move" | "Delete" | "Restore") {
    const disk = files.slice();
    for (const entry of selected) {
      const key =
        action === "Copy" || action === "Move" ? destination : entry.folder;
      const index = disk.indexOf(entry);
      if (action === "Delete") disk[index] = { ...entry, deleted: true };
      else if (action === "Copy") {
        disk.push({
          ...entry,
          id: newId(),
          folder: key,
          name: uniqueName(disk, entry.name, key),
        });
      } else if (action === "Restore" || key !== entry.folder) {
        disk[index] = {
          ...entry,
          deleted: false,
          folder: key,
          name: uniqueName(disk, entry.name, key),
        };
      }
    }
    const message =
      action === "Delete"
        ? "Moved to Recycle Bin"
        : action === "Restore"
          ? "Restored"
          : `${action === "Copy" ? "Copied" : "Moved"} to ${folderName(story, destination)}`;
    notify(message);
    mark([]);
    ask(null);
    update({}, disk);
  }

  function toggle(id: string) {
    mark(
      marked.includes(id)
        ? marked.filter((key) => key !== id)
        : [...marked, id],
    );
    notify("");
  }

  return (
    <fieldset
      class="app-body explorer"
      aria-label="File browser"
      onKeyDown={(event) => {
        if (
          command ||
          event.isComposing ||
          (event.target as Element).matches("input[type=search],select")
        )
          return;
        if (event.key === "Delete" && first && !first.deleted)
          execute("Delete");
        if (
          event.key === "F2" &&
          first &&
          !first.deleted &&
          selected.length === 1
        )
          ask("Rename");
        if (event.altKey && event.key === "ArrowUp" && up) {
          event.preventDefault();
          folderAt(up);
        }
      }}
    >
      {file ? (
        <>
          <div class="path">
            <button
              ref={back}
              type="button"
              class="icon-button"
              aria-label="Back to folder"
              onClick={() => visit(past.at(-1) ?? { folder, query }, "back")}
            >
              <ArrowLeft size={17} />
            </button>
            <span title={file.name}>{file.name}</span>
            {file.photo && panel !== "Photos" && (
              <button type="button" onClick={() => separate("Photos")}>
                Open in Photos
              </button>
            )}
          </div>
          {file.photo ? (
            <PhotoViewer
              key={file.id}
              story={story}
              id={file.photo}
              view={view}
              update={update}
              step={step}
            />
          ) : (
            <div class="file-details">
              <p>{file.text}</p>
            </div>
          )}
        </>
      ) : (
        <>
          <div class="file-tools">
            <button
              type="button"
              aria-label="Back"
              title="Back"
              disabled={!past.length}
              onClick={() => {
                const prev = past.at(-1);
                if (prev) visit(prev, "back");
              }}
            >
              <ArrowLeft size={17} />
            </button>
            <button
              type="button"
              aria-label="Forward"
              title="Forward"
              disabled={!future.length}
              onClick={() => {
                const next = future.at(-1);
                if (next) visit(next, "forward");
              }}
            >
              <ArrowRight size={17} />
            </button>
            <button
              type="button"
              aria-label="Up"
              title="Up"
              disabled={!up}
              onClick={() => up && folderAt(up)}
            >
              <ArrowUp size={17} />
            </button>
            <select
              aria-label="Location"
              value={folder}
              onChange={(event) =>
                folderAt(event.currentTarget.value as Location)
              }
            >
              {locations.map((key) => (
                <option key={key} value={key}>
                  {parent[key] && "↳ "}
                  {folderName(story, key)}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-label="New folder window"
              title="New folder window"
              onClick={() => separate(panel === "Files" ? "Files 2" : "Files")}
            >
              <PanelsTopLeft size={17} />
            </button>
          </div>
          <div class="file-tools">
            <input
              type="search"
              aria-label="Search files"
              placeholder={bin ? "Search bin" : "Search all files"}
              value={query}
              onInput={(event) => {
                mark([]);
                notify("");
                update({ query: event.currentTarget.value });
              }}
            />
            <select
              aria-label="Sort files"
              value={folder === "Recent files" ? "Recently opened" : sort}
              disabled={folder === "Recent files"}
              onChange={(event) =>
                update({ sort: event.currentTarget.value as View["sort"] })
              }
            >
              <option>Name</option>
              <option>Type</option>
              <option>Recently opened</option>
            </select>
            <button
              type="button"
              aria-label={list ? "Thumbnail view" : "List view"}
              title={list ? "Thumbnail view" : "List view"}
              onClick={() => update({ list: !list })}
            >
              {list ? <Grid2X2 size={17} /> : <List size={17} />}
            </button>
          </div>
          <div class="directory" ref={directory}>
            <nav aria-label="Folders">
              {locations.map((key) => (
                <button
                  type="button"
                  key={key}
                  class={parent[key] ? "subfolder" : ""}
                  aria-current={
                    folder === key && !query ? "location" : undefined
                  }
                  onClick={() => folderAt(key)}
                >
                  {key === "Recent files" ? (
                    <Clock3 size={16} />
                  ) : key === "Recycle Bin" ? (
                    <Trash2 size={16} />
                  ) : (
                    <FolderOpen size={16} />
                  )}
                  {folderName(story, key)}
                </button>
              ))}
            </nav>
            <div class={`file-list${list ? " list-view" : ""}`}>
              {child && !query && (
                <div class="file-tile">
                  <button
                    type="button"
                    aria-label={`Open folder ${folderName(story, child)}`}
                    onClick={() => folderAt(child)}
                  >
                    <img src="/art/files.svg" alt="" />
                    <span>{folderName(story, child)}</span>
                  </button>
                </div>
              )}
              {rows.map((entry) => (
                <div key={entry.id} class="file-tile">
                  <input
                    type="checkbox"
                    aria-label={`Select ${entry.name}`}
                    checked={marked.includes(entry.id)}
                    onChange={() => toggle(entry.id)}
                  />
                  <button
                    type="button"
                    data-file={entry.id}
                    aria-label={entry.name}
                    onClick={(event) =>
                      event.ctrlKey || event.metaKey
                        ? toggle(entry.id)
                        : showItem(entry)
                    }
                    onContextMenu={(event) => {
                      event.preventDefault();
                      mark([entry.id]);
                    }}
                  >
                    {entry.photo ? (
                      <Picture story={story} id={entry.photo} thumbnail />
                    ) : (
                      <FileText size={48} strokeWidth={1.4} />
                    )}
                    <span>{entry.name}</span>
                    {(list || query || bin || folder === "Recent files") && (
                      <small>{folderName(story, entry.folder)}</small>
                    )}
                  </button>
                </div>
              ))}
              {!rows.length && (!child || query) && (
                <small>
                  {query ? "No matching files" : `${title} is empty`}
                </small>
              )}
            </div>
          </div>
        </>
      )}
      {first ? (
        <div class="file-tools file-actions">
          {first.deleted ? (
            <button type="button" onClick={() => execute("Restore")}>
              Restore
            </button>
          ) : (
            <>
              <button type="button" onClick={() => ask("Copy")}>
                Copy
              </button>
              <button type="button" onClick={() => ask("Move")}>
                Move
              </button>
              <button
                type="button"
                disabled={selected.length !== 1}
                onClick={() => ask("Rename")}
              >
                Rename
              </button>
              <button type="button" onClick={() => execute("Delete")}>
                Delete
              </button>
            </>
          )}
          <button
            type="button"
            disabled={selected.length !== 1}
            onClick={() => ask("Properties")}
          >
            Properties
          </button>
        </div>
      ) : (
        !notice && (
          <small class="file-hint">
            Check a file to manage it. Drag a picture to Messages.
          </small>
        )
      )}
      {notice && (
        <small class="file-hint" role="status">
          {notice}
        </small>
      )}
      {first && command === "Rename" && (
        <NameDialog
          story={story}
          files={files}
          item={first}
          cancel={() => ask(null)}
          submit={(name) => {
            update(
              {},
              files.map((f) => (f === first ? { ...f, name } : f)),
            );
            ask(null);
          }}
        />
      )}
      {first && (command === "Copy" || command === "Move") && (
        <Prompt title={`${command} to`} cancel={() => ask(null)}>
          <p>
            {selected.length === 1 ? first.name : `${selected.length} files`}
          </p>
          <FolderPicker story={story} folder={destination} choose={choose} />
          <div class="dialog-actions">
            <button type="button" onClick={() => execute(command)}>
              {command}
            </button>
            <button type="button" onClick={() => ask(null)}>
              Cancel
            </button>
          </div>
        </Prompt>
      )}
      {first && command === "Properties" && (
        <Prompt title="Properties" cancel={() => ask(null)}>
          <p>
            <b>{first.name}</b>
          </p>
          <p>
            {first.deleted && "Recycle Bin · "}
            {folderName(story, first.folder)}
          </p>
          {metadata ? (
            <>
              <p>Picture · Taken {metadata.taken}</p>
              {metadata.uploaded && <p>Uploaded {metadata.uploaded}</p>}
              <p>{metadata.alt}</p>
            </>
          ) : (
            <p>Text file · {first.text?.length} characters</p>
          )}
          <div class="dialog-actions">
            <button type="button" onClick={() => ask(null)}>
              Close
            </button>
          </div>
        </Prompt>
      )}
    </fieldset>
  );
}
