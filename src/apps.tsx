import {
  Bookmark,
  ChevronRight,
  Globe,
  MessageCircle,
  Users,
} from "lucide-preact";
import type { RefObject } from "preact";
import { useRef } from "preact/hooks";
import { Files } from "./files";
import { type Contact, contacts, handles } from "./friends";
import {
  type AppState,
  initialFiles,
  initialView,
  type PhotoId,
  photos,
  remember,
} from "./library";
import { Notes } from "./notes";
import { Picture } from "./picture";
import type { Story } from "./stories";
import { type Post, timeline } from "./timeline";
import type { AppId } from "./windows";

export { type AppState, initialAppState, isAppState } from "./library";

export type App = Exclude<AppId, "Messages">;
export type AppProps = {
  story: Story;
  state: AppState;
  onChange: (state: AppState) => void;
  open: (app: AppId) => void;
  message: (name: Contact) => void;
  notesClose?: RefObject<((close: () => void) => void) | null>;
};

export function Apps({ app, ...props }: AppProps & { app: App }) {
  if (app === "Loop") return <Loop {...props} />;
  if (app === "Notes") return <Notes {...props} />;
  return <Files panel={app} {...props} />;
}

function Avatar({ handle }: { handle: string }) {
  if (handle === "@pippin")
    return <span class="portrait pippin" aria-hidden="true" />;
  const icon = contacts.find((n) => `@${handles[n]}` === handle);
  return (
    <img
      width="40"
      alt=""
      src={`/art/${icon ? handles[icon] : handle === "@nightbus" ? "you" : "cafe"}.svg`}
    />
  );
}
function postId(post: Post) {
  return post.photo ?? post.handle + post.time;
}

function Loop({ story, state, onChange, open, message }: AppProps) {
  const feed = useRef<HTMLDivElement>(null);
  const comment = useRef<HTMLDivElement>(null);
  const gallery = photos(story);
  const posts = timeline(story);
  const filter = state.loopFilter;
  const profile = posts.find((post) => post.handle === filter);
  const contact = contacts.find((n) => `@${handles[n]}` === filter);
  const saved = state.savedPosts ?? [];
  const filtered = posts.filter((post) =>
    filter === "Saved"
      ? saved.includes(postId(post))
      : !filter || [post.handle, post.tag].includes(filter),
  );

  function browse(loopFilter?: string) {
    onChange({ ...state, loopFilter });
    feed.current?.scrollTo(0, 0);
  }

  function inspect(photo: PhotoId) {
    const file = (state.disk ?? initialFiles(story)).find(
      (item) => item.id === photo,
    );
    if (!file) return;
    onChange({
      ...state,
      recent: remember(state, file.id),
      views: {
        ...state.views,
        Photos: {
          ...initialView,
          item: file.id,
          folder: file.deleted ? "Recycle Bin" : file.folder,
        },
      },
    });
    open("Photos");
  }

  return (
    <div class="app-body feed" ref={feed}>
      {!filter && (
        <div class="loop-nav">
          <b>Loop</b>
          <span>Tonight &amp; earlier</span>
          <button type="button" onClick={() => browse("Saved")}>
            <Bookmark size={15} /> Saved ({saved.length})
          </button>
        </div>
      )}
      {filter && (
        <div class="loop-filter">
          <button type="button" onClick={() => browse()}>
            All posts
          </button>
          <b>{profile?.owner ?? filter}</b>
          <small>{profile?.handle}</small>
          {contact && (
            <button type="button" onClick={() => message(contact)}>
              Message {contact}
            </button>
          )}
        </div>
      )}
      {!filtered.length && (
        <p class="caption">
          Select the bookmark on a post to save it here for this night.
        </p>
      )}
      {filtered.map((post) => {
        const {
          time,
          photo,
          owner,
          handle,
          caption,
          comment: reply,
          author,
          tag,
          edited,
        } = post;
        const id = postId(post);
        const marked = saved.includes(id);
        const featured = photo === "post";
        const audience = photo === "coast" ? "Friends" : "Public";
        return (
          <article key={id}>
            <div class="profile">
              <button
                type="button"
                class="identity"
                aria-label={`Profile of ${owner}`}
                onClick={() => browse(handle)}
              >
                <Avatar handle={handle} />
                <span>
                  <b>{owner}</b>
                  <small>{handle}</small>
                </span>
              </button>
              <div class="post-info">
                <time>{photo ? gallery[photo].uploaded : time}</time>
                <small>
                  {audience === "Friends" ? (
                    <Users size={13} />
                  ) : (
                    <Globe size={13} />
                  )}
                  {audience}
                </small>
              </div>
              <button
                type="button"
                class="bookmark"
                aria-label={`${marked ? "Unsave" : "Save"} post by ${owner} at ${photo ? gallery[photo].uploaded : time}`}
                aria-pressed={marked}
                onClick={() =>
                  onChange({
                    ...state,
                    savedPosts: marked
                      ? saved.filter((p) => p !== id)
                      : [...saved, id],
                  })
                }
              >
                <Bookmark size={16} fill={marked ? "currentColor" : "none"} />
              </button>
            </div>
            {photo && (
              <button
                class="loop-picture"
                type="button"
                aria-label={`Open picture from ${handle}`}
                onClick={() => inspect(photo)}
              >
                <Picture id={photo} story={story} />
              </button>
            )}
            <p class="caption">
              {caption}{" "}
              <button type="button" class="tag" onClick={() => browse(tag)}>
                {tag}
              </button>
            </p>
            {edited && (
              <details class="loop-edit">
                <summary>Edited · 12 Sep · 8:30 pm</summary>
                <p>{edited}</p>
              </details>
            )}
            {featured && (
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
                <span>
                  {state.comments ? "Hide comment" : "View 1 comment"}
                </span>
                <ChevronRight class="arrow" size={16} />
              </button>
            )}
            {(!featured || state.comments) && (
              <div ref={featured ? comment : undefined} class="comment">
                <Avatar handle={author} />
                <p>
                  <button
                    type="button"
                    class="tag"
                    onClick={() => browse(author)}
                  >
                    {author}
                  </button>{" "}
                  {reply}
                </p>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
