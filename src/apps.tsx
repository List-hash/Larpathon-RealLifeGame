import {
  ArrowLeft,
  ChevronRight,
  FileText,
  FolderOpen,
  MessageCircle,
  ZoomIn,
  ZoomOut,
} from "lucide-preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import type { Story } from "./stories";

export type App = "Loop" | "Files" | "Notes";

export type AppState = {
  notes: string;
  wrap: boolean;
  comments: boolean;
  file: "photo" | "text" | null;
  zoom: number;
};

export const initialAppState: AppState = {
  notes: "",
  wrap: true,
  comments: false,
  file: null,
  zoom: 100,
};

const zoomStep = 50;
const maxZoom = 300;

export function isAppState(value: unknown): value is AppState {
  if (!value || typeof value !== "object") return false;
  const { notes, wrap, comments, file, zoom } = value as Partial<AppState>;
  return (
    typeof notes === "string" &&
    typeof wrap === "boolean" &&
    typeof comments === "boolean" &&
    (file === null || file === "photo" || file === "text") &&
    typeof zoom === "number" &&
    zoom >= 100 &&
    zoom <= maxZoom &&
    zoom % zoomStep === 0
  );
}

type Props = {
  story: Story;
  state: AppState;
  onChange: (state: AppState) => void;
};

export function Apps({ app, ...props }: Props & { app: App }) {
  if (app === "Loop") return <Loop {...props} />;
  if (app === "Files") return <Files {...props} />;
  return <Notes {...props} />;
}

function Loop({ story, state, onChange }: Props) {
  const { post } = story;
  const comment = useRef<HTMLDivElement>(null);
  return (
    <div class="app-body feed">
      <div class="profile">
        <img
          src={post.owner === "You" ? "/art/you.svg" : "/art/cafe.svg"}
          alt=""
        />
        <div>
          <b>{post.owner}</b>
          <small>{post.handle}</small>
        </div>
        <time>{post.time}</time>
      </div>
      <figure class={`photo feed-${story.id}`}>
        <img src={`/art/${story.id}.svg`} alt={post.alt} />
      </figure>
      <p class="caption">{post.caption}</p>
      <button
        type="button"
        aria-expanded={state.comments}
        class="comments"
        onClick={() => {
          onChange({ ...state, comments: !state.comments });
          if (!state.comments)
            requestAnimationFrame(() =>
              comment.current?.scrollIntoView({ block: "nearest" }),
            );
        }}
      >
        <MessageCircle size={16} />
        <span>{state.comments ? "Hide comment" : "View 1 comment"}</span>
        <ChevronRight class="arrow" size={16} />
      </button>
      {state.comments && (
        <div ref={comment} class="comment">
          <span class="portrait pippin" aria-hidden="true" />
          <p>
            <b>@pippin</b> {post.comment}
          </p>
        </div>
      )}
    </div>
  );
}

function Files({ story, state, onChange }: Props) {
  const { file, zoom } = state;
  const picture = story.file;
  const image = `/art/${story.id}.svg`;
  const folder = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const previous = useRef(file);
  const view = useRef<HTMLElement>(null);
  const pan = useRef({ x: 0, y: 0 });

  useLayoutEffect(() => {
    if (previous.current === file) return;
    if (file) back.current?.focus();
    else
      folder.current
        ?.querySelector<HTMLButtonElement>(`[data-file="${previous.current}"]`)
        ?.focus();
    previous.current = file;
  }, [file]);

  function open(file: AppState["file"]) {
    onChange({ ...state, file, zoom: 100 });
  }

  function magnify(percent: number) {
    const frame = view.current;
    if (!frame) return;
    const scale = percent / zoom;
    const x = (frame.scrollLeft + frame.clientWidth / 2) * scale;
    const y = (frame.scrollTop + frame.clientHeight / 2) * scale;
    onChange({ ...state, zoom: percent });
    requestAnimationFrame(() => {
      frame.scrollTo(x - frame.clientWidth / 2, y - frame.clientHeight / 2);
    });
  }

  return (
    <div class="app-body explorer">
      <div class="path">
        {file && (
          <button
            ref={back}
            type="button"
            class="icon-button"
            aria-label="Back to folder"
            onClick={() => open(null)}
          >
            <ArrowLeft size={17} />
          </button>
        )}
        <FolderOpen size={18} /> Pictures <ChevronRight size={14} />
        <span>{story.name}</span>
      </div>
      {!file ? (
        <div class="file-list" ref={folder}>
          <button type="button" data-file="photo" onClick={() => open("photo")}>
            <img src={image} alt="" />
            <span>{picture.name}</span>
          </button>
          <button type="button" data-file="text" onClick={() => open("text")}>
            <FileText size={48} strokeWidth={1.4} />
            <span>{picture.sidecar}</span>
          </button>
        </div>
      ) : file === "photo" ? (
        <>
          <div class="zoom-controls">
            <button
              type="button"
              aria-label="Zoom out"
              disabled={zoom === 100}
              onClick={() => magnify(zoom - zoomStep)}
            >
              <ZoomOut size={16} />
            </button>
            <output aria-label="Zoom">{zoom}%</output>
            <button
              type="button"
              aria-label="Zoom in"
              disabled={zoom === maxZoom}
              onClick={() => magnify(zoom + zoomStep)}
            >
              <ZoomIn size={16} />
            </button>
            <button
              type="button"
              disabled={zoom === 100}
              onClick={() => magnify(100)}
            >
              Fit
            </button>
          </div>
          <figure
            class="photo inspection"
            ref={view}
            tabIndex={zoom > 100 ? 0 : undefined}
            onPointerDown={(event) => {
              if (
                zoom === 100 ||
                event.pointerType !== "mouse" ||
                event.button !== 0
              )
                return;
              const frame = event.currentTarget;
              frame.setPointerCapture(event.pointerId);
              pan.current = {
                x: event.clientX + frame.scrollLeft,
                y: event.clientY + frame.scrollTop,
              };
            }}
            onPointerMove={(event) => {
              const frame = event.currentTarget;
              if (
                event.pointerType === "mouse" &&
                frame.hasPointerCapture(event.pointerId)
              )
                frame.scrollTo(
                  pan.current.x - event.clientX,
                  pan.current.y - event.clientY,
                );
            }}
          >
            <img
              src={image}
              alt={picture.alt}
              draggable={false}
              style={{ width: `${zoom}%` }}
            />
          </figure>
          <div class="file-details">
            <b>{picture.name}</b>
            <p>{picture.detail}</p>
          </div>
        </>
      ) : (
        <div class="file-details">
          <b>{picture.sidecar}</b>
          <p>{picture.memo}</p>
        </div>
      )}
    </div>
  );
}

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

function Notes({ state, onChange }: Props) {
  const editor = useRef<HTMLTextAreaElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [finding, setFinding] = useState(false);
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [status, setStatus] = useState("");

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
        if (event.isComposing) return;
        if (event.key === "Escape" && finding) {
          event.stopPropagation();
          toggleFind(false);
        } else if (
          (event.ctrlKey || event.metaKey) &&
          event.key.toLowerCase() === "f"
        ) {
          event.preventDefault();
          toggleFind(true);
        }
      }}
    >
      <div class="note-tools">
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
        {status || "Private · Never shared with friends"}
      </small>
    </fieldset>
  );
}
