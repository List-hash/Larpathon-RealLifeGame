import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  FileText,
  FolderOpen,
  MessageCircle,
  Pin,
  Plus,
  ZoomIn,
} from "lucide-preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { connected } from "./game";
import { type Source, type Story, sourceNames, sources } from "./stories";

export type App = "Loop" | "Files" | "Notes";
type Props = {
  story: Story;
  app: App;
  pins: Source[];
  discussed: Source[];
  pin: (source: Source) => void;
  explore: (source: Source) => void;
};

export function SaveClue({
  source,
  pins,
  pin,
}: Pick<Props, "pins" | "pin"> & { source: Source }) {
  const saved = pins.includes(source);
  return (
    <button type="button" class="action save" onClick={() => pin(source)}>
      {saved ? (
        <>
          <Check size={17} />
          View in chat
        </>
      ) : (
        <>
          <Pin size={16} />
          Save clue
        </>
      )}
    </button>
  );
}

export function Apps({ app, story, pins, pin, discussed, explore }: Props) {
  const [comments, showComments] = useState(false);
  const [file, open] = useState<"photo" | "text" | null>(null);
  const [detail, inspect] = useState<number | null>(null);
  const { post, file: picture } = story;
  const image = `/art/${story.id}.svg`;
  const selected = detail === null ? undefined : picture.spots[detail];
  const reveal = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (
      (app === "Loop" && comments) ||
      (app === "Files" && selected && file === "photo")
    ) {
      reveal.current?.scrollIntoView({ block: "nearest" });
    }
  }, [app, comments, file, selected]);

  if (app === "Loop")
    return (
      <div class="app-body">
        <div class="profile">
          <img
            src={post.owner === "You" ? "/art/you.svg" : "/art/cafe.svg"}
            alt=""
          />
          <div>
            <b>{post.owner}</b>
            <small>{post.handle}</small>
          </div>
          <small>{post.time}</small>
        </div>
        <figure class={`photo feed-${story.id}`}>
          <img src={image} alt={post.alt} />
        </figure>
        <p class="caption">{post.caption}</p>
        <button
          type="button"
          aria-expanded={comments}
          class="comments"
          onClick={() => showComments(!comments)}
        >
          <MessageCircle size={17} />
          {comments ? "Hide comment" : "View 1 comment"}
          <ChevronRight class="arrow" size={17} />
        </button>
        {comments && (
          <div ref={reveal} class="comment">
            <p>
              <b>@pippin</b> {post.comment}
            </p>
            <SaveClue source="loop" pins={pins} pin={pin} />
          </div>
        )}
      </div>
    );

  if (app === "Files")
    return (
      <div class="app-body">
        <div class="path">
          {file && (
            <button
              type="button"
              class="icon-button"
              aria-label="Back to folder"
              onClick={() => open(null)}
            >
              <ArrowLeft size={17} />
            </button>
          )}
          <FolderOpen size={18} /> Pictures <ChevronRight size={14} />{" "}
          {story.name}
        </div>
        {!file ? (
          <div class="file-list">
            <button type="button" onClick={() => open("photo")}>
              <img src={image} alt="" />
              <ZoomIn size={16} />
              {picture.name}
            </button>
            <button type="button" onClick={() => open("text")}>
              <FileText size={56} strokeWidth={1.4} />
              {picture.sidecar}
            </button>
          </div>
        ) : file === "photo" ? (
          <>
            <figure class="photo inspection">
              <img src={image} alt={picture.alt} />
              {picture.spots.map((spot, i) => (
                <button
                  type="button"
                  key={spot.name}
                  class="spot"
                  aria-label={`Inspect ${spot.name}`}
                  aria-pressed={detail === i}
                  style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
                  onClick={() => inspect(i)}
                >
                  <Plus size={18} strokeWidth={3} />
                </button>
              ))}
            </figure>
            <div ref={reveal} class="file-details">
              <b>{picture.name}</b>
              <p aria-live="polite">
                {selected
                  ? (selected.description ?? picture.detail)
                  : "Select a + on the photo to inspect a detail."}
              </p>
              {selected && !selected.description && (
                <SaveClue source="files" pins={pins} pin={pin} />
              )}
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

  return (
    <div class="app-body notebook">
      <h2>My clues</h2>
      <p>Pick a saved clue to put its reply first in Messages.</p>
      {connected(story, pins) && (
        <div class="connection">
          <b>
            {story.connection.pair.map((id) => sourceNames[id]).join(" + ")}
          </b>
          <p>{story.connection.insight}</p>
          {!connected(story, discussed) && (
            <small>Bring up both clues to connect them in chat.</small>
          )}
        </div>
      )}
      {[...pins, ...sources.filter((source) => !pins.includes(source))].map(
        (source) => {
          const clue = story.clues[source];
          const found = pins.includes(source);
          const used = discussed.includes(source);
          return (
            <div key={source} class="note">
              <small>
                {sourceNames[source]}
                {used && " · Discussed"}
              </small>
              {found && (
                <>
                  <b>{clue.title}</b>
                  <p>{clue.note}</p>
                </>
              )}
              <button
                type="button"
                onClick={() => (found && !used ? pin(source) : explore(source))}
              >
                {found && !used
                  ? "Use in chat"
                  : source === "history"
                    ? "Read old messages"
                    : `Open ${sourceNames[source]}`}
                <ArrowRight size={15} />
              </button>
            </div>
          );
        },
      )}
    </div>
  );
}
