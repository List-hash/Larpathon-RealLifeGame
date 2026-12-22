import {
  Clock3,
  Paperclip,
  Phone,
  Quote,
  RotateCcw,
  Search,
  X,
} from "lucide-preact";
import type { RefObject, TargetedDragEvent } from "preact";
import { Call } from "./call";
import type { Battery, LiveIssue, Variation } from "./energy";
import { type PhotoId, photoDragType, photoIds, photos } from "./library";
import { Picture } from "./picture";
import { newId, play, settle } from "./play";
import "./chat.css";
import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { type Contact, contacts, friend, handles } from "./friends";
import {
  progress,
  replyTo,
  requestFor,
  spokenTurn,
  type Tone,
  type Turn,
  tones,
  validReply,
} from "./game";
import { type Story, type Topic, topics } from "./stories";

type Sent = {
  you: true;
  text: string;
  live: boolean;
  time: number;
  id?: string;
  photo?: PhotoId;
};
type Consequence = {
  after: number;
  tone: Tone;
  topic?: Topic;
  invited: boolean;
  promised: boolean;
  witnessed?: boolean;
  detail?: boolean;
  opened?: boolean;
};
type Received = {
  gemini?: boolean;
  you: false;
  text: string;
  live: boolean;
  count: number;
  tone: Tone;
  topic?: Topic;
};
type Thread = {
  attachment?: PhotoId;
  effects?: Consequence[];
  messages: (Sent | Received)[];
  draft: string;
  history: boolean;
  unread: number;
};
type ChatState = Record<Contact, Thread> & { selected: Contact };
export type ChatSave = Omit<ChatState, "June" | "Sol"> &
  Partial<Pick<ChatState, "June" | "Sol">>;

type Props = {
  battery: Battery;
  gemini: boolean;
  openChat: RefObject<((name: Contact) => void) | null>;
  variation?: Variation;
  openNotes: () => void;
  messagesOpen: boolean;
  story: Story;
  enabled: boolean;
  active: boolean;
  initial?: ChatSave;
  onChange?: (save: ChatSave) => void;
  onUnread?: (count: number) => void;
  paused?: LiveIssue;
  onUnavailable: (reason: LiveIssue) => void;
  resume: () => void;
  restart: () => void;
  next: () => void;
};

export function isChatSave(input: unknown): input is ChatSave {
  if (!input || typeof input !== "object") return false;
  const save = input as ChatSave;
  if (!contacts.includes(save.selected)) return false;
  return contacts.every((name) => {
    const thread = save[name];
    if (
      thread === undefined &&
      (name === "June" || name === "Sol") &&
      name !== save.selected
    )
      return true;
    if (
      !thread ||
      !Array.isArray(thread.messages) ||
      (thread.attachment !== undefined &&
        !photoIds.includes(thread.attachment)) ||
      (thread.effects !== undefined &&
        (!Array.isArray(thread.effects) ||
          !thread.effects.every(
            (e) =>
              e &&
              Number.isSafeInteger(e.after) &&
              e.after >= 0 &&
              tones.includes(e.tone) &&
              (e.topic === undefined || topics.includes(e.topic)) &&
              typeof e.invited === "boolean" &&
              typeof e.promised === "boolean" &&
              (e.opened === undefined || typeof e.opened === "boolean"),
          ))) ||
      typeof thread.history !== "boolean" ||
      typeof thread.draft !== "string" ||
      !Number.isSafeInteger(thread.unread) ||
      thread.unread < 0
    )
      return false;
    let pending = 0;
    let replies = 0;
    for (const message of thread.messages) {
      if (
        !message ||
        typeof message.live !== "boolean" ||
        typeof message.text !== "string"
      )
        return false;
      if (
        message.you === true &&
        Number.isFinite(message.time) &&
        (message.photo === undefined || photoIds.includes(message.photo)) &&
        (message.id === undefined ||
          (typeof message.id === "string" && /^[\w-]{1,100}$/.test(message.id)))
      )
        pending++;
      else if (
        message.you === false &&
        tones.includes(message.tone) &&
        (message.topic === undefined || topics.includes(message.topic)) &&
        Number.isSafeInteger(message.count) &&
        message.count > 0 &&
        message.count <= pending
      ) {
        pending -= message.count;
        replies++;
      } else return false;
    }
    return thread.unread <= replies;
  });
}

// A reply can arrive after newer messages. Keep the screen in chronological
// order and consume only the messages that belonged to that batch.
function conversation(thread: Thread, story: Story, name: Contact) {
  const { messages, effects } = thread;
  const turns: Turn[] = [];
  const pending: Sent[] = [];
  for (const m of messages) {
    if (m.you) pending.push(m);
    else {
      const line = pending
        .splice(0, m.count)
        .map((sent) => sent.text)
        .join("\n");
      turns.push({
        line,
        reply: m.text,
        tone: m.tone,
        topic: m.topic,
        live: m.live,
        gemini: m.gemini === true,
      });
    }
  }
  // A call changes the relationship without adding a line to the text log.
  for (const effect of effects?.slice().reverse() ?? []) {
    turns.splice(effect.after, 0, {
      tone: effect.tone,
      topic: effect.topic,
      line: effect.tone,
      reply: effect.invited
        ? story.invitation
        : name !== "Mira" && effect.witnessed
          ? friend(story, name).witnessed
          : name !== "Mira" && effect.detail
            ? friend(story, name).detail
            : "",
      live: false,
      promised: effect.promised,
      opened: effect.opened,
    });
  }
  return { turns, pending };
}

function deliver(thread: Thread, turn: Turn, count: number): Thread {
  const { reply, tone, topic, live } = turn;
  return {
    ...thread,
    messages: [
      ...thread.messages,
      {
        you: false,
        text: reply,
        count,
        tone,
        topic,
        live,
        gemini: turn.gemini,
      },
    ],
    unread: thread.unread + 1,
  };
}

function startChat(story: Story, initial?: ChatSave): ChatState {
  const blank = { messages: [], draft: "", history: false, unread: 0 };
  const chat: ChatState = {
    selected: "Mira",
    Mira: blank,
    Pippin: blank,
    June: blank,
    Sol: blank,
    ...initial,
  };
  if (!initial) return chat;
  // Unsent batches need no network lookup. Never resubmit a saved message.
  for (const name of contacts) {
    const { turns, pending } = conversation(chat[name], story, name);
    if (!pending.length || progress(turns).outcome !== "talking") continue;
    if (pending[0]?.live && pending[0]?.id) continue;
    const line = pending.map((m) => m.text).join("\n");
    chat[name] = deliver(
      chat[name],
      replyTo(name, story, turns, line),
      pending.length,
    );
  }
  return chat;
}

function useConversation(
  name: Contact,
  thread: Thread,
  story: Story,
  enabled: boolean,
  gemini: boolean,
  variation: Variation | undefined,
  receive: (turn: Turn, count: number, issue?: LiveIssue) => void,
) {
  const { turns, pending } = useMemo(
    () => conversation(thread, story, name),
    [thread.messages, thread.effects],
  );
  const state = useMemo(() => progress(turns), [turns]);
  const busy = useRef(false);
  const restored = useRef(pending.at(-1));
  const controller = useRef(new AbortController());
  useLayoutEffect(() => () => controller.current.abort(), []);

  useLayoutEffect(() => {
    const first = pending[0];
    const last = pending.at(-1);
    if (!first || !last || busy.current || state.outcome !== "talking") return;
    const recovery = restored.current;
    const batch =
      recovery && pending.includes(recovery)
        ? pending.slice(0, pending.indexOf(recovery) + 1)
        : pending;
    const deadline = recovery
      ? 0
      : Math.min(first.time + 4000, last.time + 1000);
    const timer = window.setTimeout(
      async () => {
        busy.current = true;
        restored.current = undefined;
        const line = batch.map((m) => m.text).join("\n");
        const { signal } = controller.current;
        const live =
          (enabled || !!recovery) &&
          line.length <= 960 &&
          batch.every((m) => m.live);
        const id = first.id ?? newId();
        const response = !live
          ? undefined
          : recovery
            ? await play(undefined, signal, id)
            : await play(
                {
                  ...requestFor(story, turns, line, gemini),
                  contact: handles[name],
                  id,
                  variation: variation && {
                    opener: variation.opener,
                    hint: variation.hint,
                  },
                },
                signal,
              );
        const ai = validReply(response) ? response : undefined;
        if (signal.aborted) return;
        busy.current = false;
        const turn = replyTo(name, story, turns, line, ai);
        if (ai && response?.gemini) turn.gemini = true;
        receive(
          turn,
          batch.length,
          live && !ai && !recovery ? (response?.issue ?? "offline") : undefined,
        );
        if (live && (ai || !recovery)) void settle(id, !!ai);
      },
      Math.max(0, deadline - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [pending, enabled, gemini]);

  return {
    ...state,
    turns,
    typing: pending.length > 0 && state.outcome === "talking",
  };
}

function Bubble({
  name,
  text,
  quote,
}: {
  name: string;
  text: string;
  quote?: () => void;
}) {
  return (
    <p class={name === "You" ? "bubble mine" : "bubble"}>
      <b>{name}</b> <span>{text}</span>
      {quote && (
        <button
          type="button"
          class="quote"
          aria-label={`Quote ${text}`}
          onClick={quote}
        >
          <Quote size={14} />
        </button>
      )}
    </p>
  );
}

const pauseReasons: Record<LiveIssue, string> = {
  key: "Gemini rejected the API key. Check GEMINI_API_KEY.",
  access: "Gemini denied access. Check key permissions.",
  billing: "Check Gemini billing.",
  model: "Model unavailable. Check GEMINI_MODEL.",
  quota: "Gemini usage limit reached.",
  busy: "Gemini is busy.",
  timeout: "Gemini timed out.",
  connection: "The server couldn’t reach Gemini.",
  invalid: "Gemini returned an unreadable reply.",
  request: "Gemini couldn’t complete the request.",
  capacity: "Check Social Battery.",
  offline: "Check the game server connection.",
};

export function Chat({
  story,
  battery,
  gemini,
  openChat,
  variation,
  openNotes,
  messagesOpen,
  enabled: live,
  active,
  initial,
  onChange,
  onUnread,
  paused,
  onUnavailable,
  resume,
  restart,
  next,
}: Props) {
  const [chat, setChat] = useState(() => startChat(story, initial));
  const [search, setSearch] = useState(false);
  const [term, setTerm] = useState("");
  const [picker, setPicker] = useState(false);
  const [call, startCall] = useState<Contact | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const composing = useRef(false);
  const scroll = useRef(new Map<string, number>());
  const name = chat.selected;
  const { draft, history, messages, unread, attachment } = chat[name];
  const page = history ? `${name}-history` : name;
  const previousPage = useRef(page);
  const counts = contacts.reduce(
    (total, contact) => total + chat[contact].unread,
    0,
  );
  function receive(contact: Contact) {
    return (turn: Turn, count: number, issue?: LiveIssue) => {
      update(contact, (thread) => deliver(thread, turn, count));
      if (issue) onUnavailable(issue);
    };
  }
  function useThread(contact: Contact) {
    return useConversation(
      contact,
      chat[contact],
      story,
      live,
      gemini,
      variation,
      receive(contact),
    );
  }
  const threads = {
    Mira: useThread("Mira"),
    Pippin: useThread("Pippin"),
    June: useThread("June"),
    Sol: useThread("Sol"),
  };
  const { Mira: mira } = threads;
  const state = threads[name];
  const ended = mira.outcome !== "talking";
  const offline = state.outcome === "left";
  const mood =
    name !== "Mira"
      ? "normal"
      : state.outcome === "open"
        ? "happy"
        : state.warned
          ? "upset"
          : state.engaged
            ? "normal"
            : "worried";

  function select(contact: Contact) {
    setSearch(false);
    setPicker(false);
    setTerm("");
    setChat((current) => ({ ...current, selected: contact }));
  }
  useLayoutEffect(() => {
    openChat.current = (contact) => {
      select(contact);
      update(contact, (thread) => ({ ...thread, history: false }));
    };
    return () => {
      openChat.current = null;
    };
  }, [openChat]);
  function update(contact: Contact, change: (thread: Thread) => Thread) {
    setChat((current) => ({ ...current, [contact]: change(current[contact]) }));
  }
  useLayoutEffect(() => {
    if (!messagesOpen) startCall(null);
  }, [messagesOpen]);
  function answerCall(line: string) {
    if (!call || ended) return { reply: "", ended: true };
    const turns = threads[call].turns;
    const turn = spokenTurn(call, story, turns, line);
    const outcome =
      call === "Mira" ? progress([...turns, turn]).outcome : "talking";
    const promised = /\b(i promise|i swear|i[’']?ll|i will)\b/i.test(line);
    update(call, (thread) => ({
      ...thread,
      effects: [
        ...(thread.effects ?? []),
        {
          after: thread.messages.filter((m) => !m.you).length,
          tone: turn.tone,
          topic: turn.topic,
          invited: turn.reply === story.invitation,
          witnessed:
            call !== "Mira" && turn.reply === friend(story, call).witnessed,
          detail: call !== "Mira" && turn.reply === friend(story, call).detail,
          promised,
          opened: outcome === "open",
        },
      ],
    }));
    return {
      reply: turn.reply,
      ended: outcome !== "talking",
    };
  }

  useLayoutEffect(() => {
    onChange?.(chat);
  }, [chat]);
  useLayoutEffect(() => {
    onUnread?.(counts);
  }, [counts]);
  useLayoutEffect(() => {
    if (active && !history && unread)
      update(name, (thread) => ({ ...thread, unread: 0 }));
  }, [active, page, unread]);
  useLayoutEffect(() => {
    const view = log.current;
    if (view)
      view.scrollTop =
        scroll.current.get(page) ?? (history ? 0 : view.scrollHeight);
  }, [page, messages, active]);
  useLayoutEffect(() => {
    if (active && previousPage.current !== page)
      input.current?.focus({ preventScroll: true });
    previousPage.current = page;
  }, [page]);

  function send() {
    const text = [
      attachment && `[Photo · ${photos(story)[attachment].alt}]`,
      draft.trim(),
    ]
      .filter(Boolean)
      .join("\n");
    if (!text || ended || history || call === name) return;
    scroll.current.delete(page);
    update(name, (thread) => ({
      ...thread,
      messages: [
        ...thread.messages,
        {
          you: true,
          text,
          time: Date.now(),
          live,
          id: newId(),
          photo: attachment,
        },
      ],
      attachment: undefined,
      draft: "",
    }));
    input.current?.focus({ preventScroll: true });
  }

  function attach(id?: PhotoId) {
    update(name, (t) => ({ ...t, attachment: id }));
    setPicker(false);
    input.current?.focus();
  }
  const dropPhoto = {
    onDragOver(e: TargetedDragEvent<HTMLDivElement>) {
      if (!history && !ended && e.dataTransfer?.types.includes(photoDragType))
        e.preventDefault();
    },
    onDrop(e: TargetedDragEvent<HTMLDivElement>) {
      e.preventDefault();
      const id = photoIds.find(
        (p) => p === e.dataTransfer?.getData(photoDragType),
      );
      if (id && !history && !ended) attach(id);
    },
  };
  const witness = name === "Mira" ? null : friend(story, name);
  const earlier = witness?.history ?? story.history;
  const opening =
    name === "Mira"
      ? [
          { name: "You", text: story.opener },
          { name, text: "it’s fine." },
          { name, text: "really. don’t worry about it." },
        ]
      : [{ name, text: witness?.opener ?? "" }];
  const lines = history
    ? earlier.map((text, i) => ({
        name: i === 1 ? "You" : name,
        text,
        photo: undefined,
      }))
    : [
        ...opening.map((m) => ({ ...m, photo: undefined })),
        ...messages.map((m) => ({
          name: m.you ? "You" : name,
          text: m.text,
          photo: m.you ? m.photo : undefined,
        })),
      ];
  const matches =
    search && term
      ? lines.filter((m) => m.text.toLowerCase().includes(term.toLowerCase()))
      : lines;
  function quote(text: string) {
    update(name, (t) => ({
      ...t,
      history: false,
      draft: `${t.draft + (t.draft ? "\n" : "")}“${text}”\n`.slice(0, 480),
    }));
    setSearch(false);
    input.current?.focus();
  }
  return (
    <>
      {call && messagesOpen && (
        <Call
          name={call}
          battery={battery}
          openNotes={openNotes}
          onHangup={() => startCall(null)}
          answer={answerCall}
        />
      )}
      <div class="contact">
        <div
          class={`portrait ${name.toLowerCase()}`}
          data-mood={mood}
          aria-hidden="true"
        />
        <div>
          <h2>{name}</h2>
          <small class={offline ? "offline" : "online"}>
            {offline ? "Offline" : state.typing ? "Typing…" : "Online"}
          </small>
        </div>
        <button
          type="button"
          class="call-friend"
          aria-label={`Call ${name}`}
          disabled={!!call || ended || state.typing}
          onClick={() => startCall(name)}
        >
          <Phone size={18} />
        </button>
        <button
          type="button"
          class="history"
          onClick={() =>
            update(name, (thread) => ({ ...thread, history: !history }))
          }
        >
          <Clock3 size={16} />
          {history ? "Tonight" : "Earlier"}
        </button>
      </div>
      <div class="contacts">
        {contacts.map((contact) => (
          <button
            type="button"
            key={contact}
            aria-pressed={contact === name}
            onClick={() => select(contact)}
          >
            <span
              class={
                contact === "Mira" && mira.outcome === "left"
                  ? "light offline"
                  : "light online"
              }
            />
            {contact}
            {!!chat[contact].unread && (
              <span class="badge">{chat[contact].unread}</span>
            )}
          </button>
        ))}
        <button
          class="toggle-search"
          type="button"
          aria-label="Search chat"
          aria-pressed={search}
          onClick={() => setSearch(!search)}
        >
          <Search size={17} />
        </button>
      </div>
      {search && (
        <div class="chat-find">
          <input
            type="search"
            aria-label="Search messages"
            placeholder="Find a message"
            value={term}
            onInput={(e) => setTerm(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setSearch(false);
            }}
          />
          <select
            aria-label="Jump to date"
            value={history ? "old" : "now"}
            onChange={(e) => {
              const old = e.currentTarget.value === "old";
              update(name, (t) => ({ ...t, history: old }));
            }}
          >
            <option value="old">Yesterday</option>
            <option value="now">{story.date}</option>
          </select>
          <button
            type="button"
            aria-label="Close search"
            onClick={() => setSearch(false)}
          >
            <X size={16} />
          </button>
        </div>
      )}
      <div
        ref={log}
        class="thread"
        role="log"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: This pane must be scrollable by keyboard.
        tabIndex={0}
        aria-label={history ? "Yesterday’s chat" : "Tonight’s chat"}
        aria-live="polite"
        {...dropPhoto}
        onScroll={(e) => {
          const view = e.currentTarget;
          if (!view.clientHeight) return;
          if (
            !history &&
            view.scrollTop + view.clientHeight >= view.scrollHeight - 2
          )
            scroll.current.delete(page);
          else scroll.current.set(page, view.scrollTop);
        }}
      >
        <div class="stamp">{history ? "Yesterday" : "Today · 9:42 pm"}</div>
        {matches.map((m) => (
          <div key={m}>
            <Bubble
              name={m.name}
              text={m.text}
              quote={
                !ended && (history || search) ? () => quote(m.text) : undefined
              }
            />
            {m.photo && (
              <div class="sent-photo">
                <Picture story={story} id={m.photo} />
              </div>
            )}
          </div>
        ))}
        {!matches.length && <small>No matching messages.</small>}
        {!history && state.typing && (
          <div class="typing">{name} is typing…</div>
        )}
      </div>
      {history ? (
        <div class="composer saved-history">
          <small class="chat-status">Earlier messages · Read only</small>
        </div>
      ) : ended ? (
        <div class="composer ending">
          <h3 aria-live="polite">
            {mira.outcome === "left" ? "Mira left the chat" : "Mira opened up"}
          </h3>
          <div>
            <button class="history" type="button" onClick={restart}>
              <RotateCcw size={16} />
              Replay
            </button>
            <button class="action" type="button" onClick={next}>
              Next night
            </button>
          </div>
        </div>
      ) : (
        <div class="composer" {...dropPhoto}>
          {picker && (
            <div class="photo-picker">
              {photoIds.map((id) => (
                <button
                  type="button"
                  key={id}
                  aria-label={`Preview ${photos(story)[id].name}`}
                  onClick={() => attach(id)}
                >
                  <Picture story={story} id={id} thumbnail />
                </button>
              ))}
            </div>
          )}
          {attachment && (
            <div class="attachment">
              <Picture story={story} id={attachment} />
              <span>{photos(story)[attachment].name}</span>
              <button
                type="button"
                aria-label="Remove attachment"
                onClick={() => attach()}
              >
                <X size={16} />
              </button>
            </div>
          )}
          <form
            class="draft"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <button
              type="button"
              class="attach"
              aria-label="Attach photo"
              aria-pressed={picker}
              onClick={() => setPicker(!picker)}
            >
              <Paperclip size={17} />
            </button>
            <textarea
              ref={input}
              disabled={call === name}
              aria-label="Your reply"
              placeholder={`Message ${name}…`}
              rows={2}
              maxLength={480}
              value={draft}
              onCompositionStart={() => {
                composing.current = true;
              }}
              onCompositionEnd={() => {
                composing.current = false;
              }}
              onBlur={() => {
                composing.current = false;
              }}
              onInput={(event) => {
                const value = event.currentTarget.value;
                update(name, (thread) => ({ ...thread, draft: value }));
              }}
              onKeyDown={(e) => {
                if (
                  e.key !== "Enter" ||
                  e.shiftKey ||
                  composing.current ||
                  e.isComposing ||
                  e.keyCode === 229
                )
                  return;
                e.preventDefault();
                if (!e.repeat) send();
              }}
            />
            <button
              type="submit"
              class="action"
              disabled={call === name || (!draft.trim() && !attachment)}
              aria-label="Send reply"
            >
              Send
            </button>
          </form>
          {paused ? (
            <small class="error live-pause">
              <span role="status">
                Live replies paused. {pauseReasons[paused]} Free chat is on.
                {!battery.available && battery.retryAt !== null && (
                  <>
                    {" "}
                    Try again around{" "}
                    {new Date(battery.retryAt).toLocaleTimeString()}.
                  </>
                )}
              </span>
              {battery.available && (
                <button
                  type="button"
                  onClick={() => {
                    resume();
                    input.current?.focus({ preventScroll: true });
                  }}
                >
                  Resume {gemini ? "Gemini" : "live replies"} · 5 energy per
                  reply
                </button>
              )}
            </small>
          ) : (
            <small class="chat-status">
              {live
                ? `${gemini ? "Gemini" : "Live"} · 5 energy per reply`
                : "Free chat · Shift + Enter for a new line"}
            </small>
          )}
        </div>
      )}
    </>
  );
}
