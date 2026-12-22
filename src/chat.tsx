import { Clock3, RotateCcw } from "lucide-preact";
import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  askPippin,
  type ChatRequest,
  progress,
  requestFor,
  respond,
  type Tone,
  type Turn,
  tones,
  validReply,
} from "./game";
import { type Story, type Topic, topics } from "./stories";

const contacts = ["Mira", "Pippin"] as const;
type Contact = (typeof contacts)[number];
type Sent = { you: true; text: string; live: boolean; time: number };
type Received = {
  you: false;
  text: string;
  live: boolean;
  count: number;
  tone: Tone;
  topic?: Topic;
};
type Thread = {
  messages: (Sent | Received)[];
  draft: string;
  history: boolean;
  unread: number;
};
export type ChatSave = Record<Contact, Thread> & { selected: Contact };

type Props = {
  story: Story;
  enabled: boolean;
  active: boolean;
  initial?: ChatSave;
  onChange?: (save: ChatSave) => void;
  onUnread?: (count: number) => void;
  onUnavailable?: () => void;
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
      !thread ||
      !Array.isArray(thread.messages) ||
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
      if (message.you === true && Number.isFinite(message.time)) pending++;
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
function conversation(messages: Thread["messages"]) {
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
      });
    }
  }
  return { turns, pending };
}

function deliver(thread: Thread, turn: Turn, count: number): Thread {
  const { reply, tone, topic, live } = turn;
  return {
    ...thread,
    messages: [
      ...thread.messages,
      { you: false, text: reply, count, tone, topic, live },
    ],
    unread: thread.unread + 1,
  };
}

function startChat(story: Story, initial?: ChatSave): ChatSave {
  const blank = { messages: [], draft: "", history: false, unread: 0 };
  if (!initial) return { selected: "Mira", Mira: blank, Pippin: blank };
  // Restore an interrupted turn once using local dialogue. Never resend it.
  const chat = { ...initial };
  for (const name of contacts) {
    const { turns, pending } = conversation(chat[name].messages);
    if (!pending.length || progress(turns).outcome !== "talking") continue;
    const line = pending.map((m) => m.text).join("\n");
    const answer = name === "Mira" ? respond : askPippin;
    chat[name] = deliver(
      chat[name],
      answer(story, turns, line),
      pending.length,
    );
  }
  return chat;
}

async function generate(body: ChatRequest, signal: AbortSignal) {
  const res = await fetch("/api/gemini", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
  });
  if (!res.ok) return;
  const value: unknown = await res.json();
  return validReply(value) ? value : undefined;
}

function useConversation(
  name: Contact,
  thread: Thread,
  story: Story,
  enabled: boolean,
  receive: (turn: Turn, count: number, failed: boolean) => void,
) {
  const { turns, pending } = useMemo(
    () => conversation(thread.messages),
    [thread.messages],
  );
  const state = useMemo(() => progress(turns), [turns]);
  const busy = useRef(false);
  const controller = useRef(new AbortController());
  useLayoutEffect(() => () => controller.current.abort(), []);

  useLayoutEffect(() => {
    const first = pending[0];
    const last = pending.at(-1);
    if (!first || !last || busy.current || state.outcome !== "talking") return;
    const deadline = Math.min(first.time + 4000, last.time + 1000);
    const timer = window.setTimeout(
      async () => {
        busy.current = true;
        const line = pending.map((m) => m.text).join("\n");
        const { signal } = controller.current;
        const live =
          enabled &&
          name === "Mira" &&
          line.length <= 960 &&
          pending.every((m) => m.live);
        const ai = live
          ? await generate(requestFor(story, turns, line), signal).catch(
              () => undefined,
            )
          : undefined;
        if (signal.aborted) return;
        busy.current = false;
        const turn =
          name === "Mira"
            ? respond(story, turns, line, ai)
            : askPippin(story, turns, line);
        receive(turn, pending.length, live && !ai);
      },
      Math.max(0, deadline - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [pending, enabled]);

  return {
    ...state,
    typing: pending.length > 0 && state.outcome === "talking",
  };
}

function Bubble({ name, text }: { name: string; text: string }) {
  return (
    <p class={name === "You" ? "bubble mine" : "bubble"}>
      <b>{name}</b> <span>{text}</span>
    </p>
  );
}

export function Chat({
  story,
  enabled,
  active,
  initial,
  onChange,
  onUnread,
  onUnavailable,
  restart,
  next,
}: Props) {
  const [chat, setChat] = useState(() => startChat(story, initial));
  const [paused, setPaused] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const composing = useRef(false);
  const scroll = useRef(new Map<string, number>());
  const name = chat.selected;
  const { draft, history, messages, unread } = chat[name];
  const page = history ? `${name}-history` : name;
  const previousPage = useRef(page);
  const live = enabled && !paused;
  const counts = chat.Mira.unread + chat.Pippin.unread;
  const mira = useConversation(
    "Mira",
    chat.Mira,
    story,
    live,
    (turn, count, failed) => {
      update("Mira", (thread) => deliver(thread, turn, count));
      if (failed) {
        setPaused(true);
        onUnavailable?.();
      }
    },
  );
  const pippin = useConversation(
    "Pippin",
    chat.Pippin,
    story,
    false,
    (turn, count) => update("Pippin", (thread) => deliver(thread, turn, count)),
  );
  const state = name === "Mira" ? mira : pippin;
  const ended = state.outcome !== "talking";
  const offline = state.outcome === "left";
  const mood =
    name === "Pippin"
      ? "normal"
      : state.outcome === "open"
        ? "happy"
        : state.warned
          ? "upset"
          : state.engaged
            ? "normal"
            : "worried";

  function update(contact: Contact, change: (thread: Thread) => Thread) {
    setChat((current) => ({ ...current, [contact]: change(current[contact]) }));
  }

  useLayoutEffect(() => {
    if (enabled) setPaused(false);
  }, [enabled]);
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
    const text = draft.trim();
    if (!text || ended || history) return;
    scroll.current.delete(page);
    update(name, (thread) => ({
      ...thread,
      messages: [
        ...thread.messages,
        { you: true, text, time: Date.now(), live: live && name === "Mira" },
      ],
      draft: "",
    }));
    input.current?.focus({ preventScroll: true });
  }

  return (
    <>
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
            onClick={() =>
              setChat((current) => ({ ...current, selected: contact }))
            }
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
      </div>
      <div
        ref={log}
        class="thread"
        role="log"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: This pane must be scrollable by keyboard.
        tabIndex={0}
        aria-label={history ? "Yesterday’s chat" : "Tonight’s chat"}
        aria-live="polite"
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
        {history ? (
          (name === "Mira" ? story.history : story.pippin.history).map(
            (line, i) => (
              <Bubble key={line} name={i === 1 ? "You" : name} text={line} />
            ),
          )
        ) : (
          <>
            {name === "Mira" ? (
              <>
                <Bubble name="You" text={story.opener} />
                <Bubble name="Mira" text="it’s fine." />
                <Bubble name="Mira" text="really. don’t worry about it." />
              </>
            ) : (
              <Bubble name="Pippin" text={story.pippin.opener} />
            )}
            {messages.map((m) => (
              <Bubble key={m} name={m.you ? "You" : name} text={m.text} />
            ))}
            {state.typing && <div class="typing">{name} is typing…</div>}
          </>
        )}
      </div>
      {history ? (
        <div class="composer saved-history">
          <small class="chat-status">Earlier messages · Read only</small>
        </div>
      ) : ended ? (
        <div class="composer ending">
          <h3 aria-live="polite">
            {offline ? "Mira left the chat" : "Mira opened up"}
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
        <div class="composer">
          <form
            class="draft"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <textarea
              ref={input}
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
              disabled={!draft.trim()}
              aria-label="Send reply"
            >
              Send
            </button>
          </form>
          {paused && name === "Mira" ? (
            <small class="error" role="status">
              Live replies paused. You can keep chatting locally.
            </small>
          ) : (
            <small class="chat-status">
              {live && name === "Mira"
                ? "Gemini receives your game chat. Keep it fictional."
                : "Shift + Enter for a new line"}
            </small>
          )}
        </div>
      )}
    </>
  );
}
