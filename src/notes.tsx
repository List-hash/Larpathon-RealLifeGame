import { Redo2, Undo2 } from "lucide-preact";
import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "preact/hooks";
import type { AppProps } from "./apps";
import { newId } from "./energy";
import { NameDialog, Prompt } from "./file-dialogs";
import {
  type AppState,
  type FileItem,
  folderName,
  initialFiles,
  remember,
} from "./library";

type Action = { close: () => void } | { load: FileItem | undefined };
type Dialog = { kind: "open" | "save" | "rename" | "unsaved"; next?: Action };

// setSelectionRange doesn't scroll an offscreen match into view. Measure the
// text up to the match at the editor's current width, including wrapped lines.
function revealMatch(editor: HTMLTextAreaElement) {
  if (
    editor.scrollHeight <= editor.clientHeight &&
    editor.scrollWidth <= editor.clientWidth
  )
    return;
  const measure = editor.cloneNode(false) as HTMLTextAreaElement;
  measure.style.cssText = `position:fixed; visibility:hidden; overflow:hidden;
    border:none; box-sizing:border-box; height:0; min-height:0; width:${editor.clientWidth}px`;
  editor.after(measure);
  const prefix = editor.value.slice(0, editor.selectionStart);
  measure.value = prefix;
  editor.scrollTop = measure.scrollHeight - editor.clientHeight / 2;
  if (editor.wrap === "off") {
    measure.value = prefix.slice(prefix.lastIndexOf("\n") + 1);
    editor.scrollLeft =
      measure.scrollWidth > editor.clientWidth
        ? measure.scrollWidth - editor.clientWidth / 2
        : 0;
  }
  measure.remove();
}

export function Notes({ story, state, onChange, notesClose }: AppProps) {
  const editor = useRef<HTMLTextAreaElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [finding, setFinding] = useState(false);
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [status, setStatus] = useState("");

  const [dialog, show] = useState<Dialog | null>(null);
  const [version, reset] = useState(0);
  const files = state.disk ?? initialFiles(story);
  const documents = files.filter(
    (file) => !file.deleted && file.text !== undefined,
  );
  const current = documents.find((file) => file.id === state.noteId);
  const dirty = state.notes !== (current?.text ?? "");
  const name = current?.name ?? "Untitled.txt";
  const resumeEditing = useRef(false);

  useLayoutEffect(() => {
    if (resumeEditing.current && !dialog) {
      resumeEditing.current = false;
      editor.current?.focus();
    }
  });

  function cancel() {
    resumeEditing.current = true;
    show(null);
  }

  // Resolve a pending New, Open or Close only after the user's save decision.
  // A new textarea also keeps undo history inside a single document.
  function finish(updated: AppState, next?: Action) {
    show(null);
    if (next && "load" in next) {
      const file = next.load;
      updated = {
        ...updated,
        notes: file?.text ?? "",
        noteId: file?.id,
        recent: file ? remember(updated, file.id) : updated.recent,
      };
      setFinding(false);
      setStatus("");
      reset(version + 1);
    }
    onChange(updated);
    if (next && "close" in next) next.close();
    else resumeEditing.current = true;
  }

  function navigate(next: Action) {
    if (dirty) show({ kind: "unsaved", next });
    else finish(state, next);
  }

  useImperativeHandle(
    notesClose,
    () => (close: () => void) => navigate({ close }),
  );

  function save(next?: Action) {
    if (!current) return show({ kind: "save", next });
    setStatus("Saved");
    finish(
      {
        ...state,
        recent: remember(state, current.id),
        disk: files.map((file) =>
          file === current ? { ...file, text: state.notes } : file,
        ),
      },
      next,
    );
  }

  function edit(command: "undo" | "redo") {
    editor.current?.focus();
    editor.current?.ownerDocument.execCommand(command);
  }

  function focusSearch() {
    search.current?.focus();
    search.current?.select();
  }

  useLayoutEffect(() => {
    if (finding) focusSearch();
  }, [finding]);

  function toggleFind(show: boolean) {
    setFinding(show);
    setStatus("");
    if (!show) return editor.current?.focus();
    const text = editor.current;
    if (text && text.selectionEnd > text.selectionStart) {
      const selected = text.value.slice(text.selectionStart, text.selectionEnd);
      if (!selected.includes("\n")) setQuery(selected);
    }
    if (finding) focusSearch();
  }

  function find(replace: boolean) {
    const text = editor.current;
    if (!text || !query) return;
    let at = text.value.indexOf(
      query,
      replace ? text.selectionStart : text.selectionEnd,
    );
    if (at < 0) at = text.value.indexOf(query);
    if (at < 0) return setStatus("No match");
    text.focus();
    text.setSelectionRange(at, at + query.length);
    if (replace) {
      // Keep replacements in the browser’s native undo history.
      if (!text.ownerDocument.execCommand("insertText", false, replacement))
        text.setRangeText(replacement, at, at + query.length, "end");
      onChange({ ...state, notes: text.value });
    }
    revealMatch(text);
    setStatus(replace ? "Replaced" : "");
  }

  return (
    <fieldset
      class="app-body notebook"
      aria-label="Text editor"
      onKeyDown={(event) => {
        if (event.isComposing || dialog) return;
        if (event.key === "Escape" && finding) {
          event.stopPropagation();
          toggleFind(false);
        } else if (event.ctrlKey || event.metaKey) {
          const key = event.key.toLowerCase();
          if (key === "f" || key === "s") {
            event.preventDefault();
            if (key === "f") toggleFind(true);
            else if (event.shiftKey) show({ kind: "save" });
            else save();
          }
        }
      }}
    >
      <div class="note-tools">
        <button type="button" onClick={() => navigate({ load: undefined })}>
          New
        </button>
        <button type="button" onClick={() => show({ kind: "open" })}>
          Open
        </button>
        <button type="button" onClick={() => save()}>
          Save
        </button>
        <button type="button" onClick={() => show({ kind: "save" })}>
          Save as
        </button>
        <button
          type="button"
          disabled={!current}
          onClick={() => show({ kind: "rename" })}
        >
          Rename
        </button>
      </div>
      <div class="note-tools">
        <button
          type="button"
          aria-label="Undo"
          title="Undo"
          onClick={() => edit("undo")}
        >
          <Undo2 size={16} />
        </button>
        <button
          type="button"
          aria-label="Redo"
          title="Redo"
          onClick={() => edit("redo")}
        >
          <Redo2 size={16} />
        </button>
        <button
          type="button"
          aria-pressed={finding}
          onClick={() => toggleFind(!finding)}
        >
          Find
        </button>
        <button
          type="button"
          aria-pressed={state.wrap}
          onClick={() => {
            onChange({ ...state, wrap: !state.wrap });
            editor.current?.focus();
          }}
        >
          Word wrap
        </button>
      </div>
      {finding && (
        <form
          class="find-replace"
          onSubmit={(event) => {
            event.preventDefault();
            find(false);
          }}
        >
          <label for="find-note">Find</label>
          <input
            ref={search}
            id="find-note"
            value={query}
            onInput={(event) => {
              setQuery(event.currentTarget.value);
              setStatus("");
            }}
          />
          <button type="submit" disabled={!query}>
            Next
          </button>
          <label for="replace-note">With</label>
          <input
            id="replace-note"
            value={replacement}
            onInput={(event) => setReplacement(event.currentTarget.value)}
          />
          <button type="button" disabled={!query} onClick={() => find(true)}>
            Replace
          </button>
        </form>
      )}
      <textarea
        key={version}
        ref={editor}
        aria-label="Private notes"
        wrap={state.wrap ? "soft" : "off"}
        spellcheck={false}
        value={state.notes}
        onInput={(event) => {
          setStatus("");
          onChange({ ...state, notes: event.currentTarget.value });
        }}
      />

      <small class="note-status" aria-live="polite">
        <b>
          {dirty && "* "}
          {name}
        </b>{" "}
        ·{" "}
        {status ? <span>{status}</span> : "Private · Never shared with friends"}
      </small>
      {dialog?.kind === "open" && (
        <Prompt title="Open text file" cancel={cancel}>
          {documents.length === 0 && (
            <p>No text files. You can restore deleted files in Files.</p>
          )}
          {documents.map((file) => (
            <button
              key={file.id}
              type="button"
              class="line"
              onClick={() =>
                file === current ? cancel() : navigate({ load: file })
              }
            >
              {file.name} <small>{folderName(story, file.folder)}</small>
            </button>
          ))}
          <div class="dialog-actions">
            <button type="button" onClick={cancel}>
              Cancel
            </button>
          </div>
        </Prompt>
      )}
      {dialog?.kind === "unsaved" && (
        <Prompt title="Unsaved changes" cancel={cancel}>
          <p>Save changes to {name}?</p>
          <div class="dialog-actions">
            <button type="button" onClick={() => save(dialog.next)}>
              Save
            </button>
            <button
              type="button"
              onClick={() => {
                reset(version + 1);
                finish(
                  { ...state, noteId: current?.id, notes: current?.text ?? "" },
                  dialog.next,
                );
              }}
            >
              Discard
            </button>
            <button type="button" onClick={cancel}>
              Cancel
            </button>
          </div>
        </Prompt>
      )}
      {(dialog?.kind === "save" || dialog?.kind === "rename") && (
        <NameDialog
          story={story}
          files={files}
          item={dialog.kind === "rename" ? current : undefined}
          cancel={cancel}
          submit={(name, folder) => {
            if (dialog.kind === "rename")
              return finish({
                ...state,
                disk: files.map((file) =>
                  file === current ? { ...file, name } : file,
                ),
              });
            const file = { id: newId(), folder, name, text: state.notes };
            setStatus("Saved");
            finish(
              {
                ...state,
                disk: [...files, file],
                noteId: file.id,
                recent: remember(state, file.id),
              },
              dialog.next,
            );
          }}
        />
      )}
    </fieldset>
  );
}
