import { ChevronRight, Globe, MessageCircle, Users } from "lucide-preact";
import type { RefObject } from "preact";
import { useRef } from "preact/hooks";
import { Files } from "./files";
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
import type { AppId } from "./windows";

export { type AppState, initialAppState, isAppState } from "./library";

export type App = Exclude<AppId, "Messages">;
export type AppProps = {
  story: Story;
  state: AppState;
  onChange: (state: AppState) => void;
  open: (app: AppId) => void;
  notesClose?: RefObject<((close: () => void) => void) | null>;
};

export function Apps({ app, ...props }: AppProps & { app: App }) {
  if (app === "Loop") return <Loop {...props} />;
  if (app === "Notes") return <Notes {...props} />;
  return <Files panel={app} {...props} />;
}

type Post = {
  photo: Exclude<PhotoId, "original">;
  handle: string;
  owner: string;
  caption: string;
  tag: string;
  comment: string;
  author: string;
  edited?: string;
};

function timeline(story: Story): Post[] {
  return [
    {
      ...story.post,
      photo: "post",
      tag:
        story.id === "print"
          ? "#tidepool"
          : story.id === "echo"
            ? "#demo"
            : "#openmic",
      author: "@pippin",
    },
    {
      photo: "cat",
      handle: "@pippin",
      owner: "Pippin",
      caption: "Roof cat is back! Same spot. Same bus. Still won’t wave.",
      edited: "Thought he’d moved away.",
      author: "@mira",
      comment: "he only waves at the first bus",
      tag: "#afterhours",
    },
    {
      photo: "coast",
      handle: "@mira",
      owner: "Mira",
      caption:
        "Last ferry, last day of summer. We made it with three minutes to spare.",
      author: "@pippin",
      comment: "I can still hear those gulls.",
      tag: "#afterhours",
    },
  ];
}

function Loop({ story, state, onChange, open }: AppProps) {
  const feed = useRef<HTMLDivElement>(null);
  const comment = useRef<HTMLDivElement>(null);
  const gallery = photos(story);
  const posts = timeline(story);
  const filter = state.loopFilter;
  const profile = posts.find((post) => post.handle === filter);
  const filtered = posts.filter(
    (post) => !filter || [post.handle, post.tag].includes(filter),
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
      {filter && (
        <div class="loop-filter">
          <button type="button" onClick={() => browse()}>
            All posts
          </button>
          <b>{profile?.owner ?? filter}</b>
          <small>{profile?.handle}</small>
        </div>
      )}
      {filtered.map(
        ({
          photo,
          owner,
          handle,
          caption,
          comment: reply,
          author,
          tag,
          edited,
        }) => {
          const featured = photo === "post";
          const audience = photo === "coast" ? "Friends" : "Public";
          return (
            <article key={photo}>
              <div class="profile">
                <button
                  type="button"
                  class="identity"
                  aria-label={`Profile of ${owner}`}
                  onClick={() => browse(handle)}
                >
                  {handle === "@pippin" ? (
                    <span class="portrait pippin" aria-hidden="true" />
                  ) : (
                    <img
                      src={
                        handle === "@mira"
                          ? "/art/mira.svg"
                          : owner === "You"
                            ? "/art/you.svg"
                            : "/art/cafe.svg"
                      }
                      alt=""
                    />
                  )}
                  <span>
                    <b>{owner}</b>
                    <small>{handle}</small>
                  </span>
                </button>
                <div class="post-info">
                  <time>{gallery[photo].uploaded}</time>
                  <small>
                    {audience === "Friends" ? (
                      <Users size={13} />
                    ) : (
                      <Globe size={13} />
                    )}
                    {audience}
                  </small>
                </div>
              </div>
              <button
                class="loop-picture"
                type="button"
                aria-label={`Open picture from ${handle}`}
                onClick={() => inspect(photo)}
              >
                <Picture id={photo} story={story} />
              </button>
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
                  {author === "@pippin" ? (
                    <span class="portrait pippin" aria-hidden="true" />
                  ) : (
                    <img src="/art/mira.svg" width={40} alt="" />
                  )}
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
        },
      )}
    </div>
  );
}
