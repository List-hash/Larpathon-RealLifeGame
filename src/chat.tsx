import {
  ArrowLeft,
  ArrowRight,
  Clock3,
  Heart,
  Pencil,
  Pin,
  RotateCcw,
  SendHorizontal,
} from "lucide-preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { SaveClue } from "./apps";
import {
  type ChatRequest,
  choices,
  connected,
  type Move,
  progress,
  requestFor,
  respond,
  type Turn,
  validReply,
} from "./game";
import type { Source, Story } from "./stories";

type Props = {
  story: Story;
  enabled: boolean;
  pins: Source[];
  history: boolean;
  setHistory: (show: boolean) => void;
  pin: (source: Source) => void;
  turns: Turn[];
  setTurns: (turns: Turn[]) => void;
  restart: () => void;
  next: () => void;
};

function Bubble({ you = false, line }: { you?: boolean; line: string }) {
  return (
    <p class={you ? "bubble mine" : "bubble"}>
      <span class="sr-only">{you ? "You" : "Mira"} </span>
      {line}
    </p>
  );
}

async function generate(body: ChatRequest) {
  const res = await fetch("/api/gemini", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) return;
  const value: unknown = await res.json();
  return validReply(value) ? value : undefined;
}

export function Chat({
  story,
  enabled,
  pins,
  pin,
  history,
  setHistory,
  turns,
  setTurns,
  restart,
  next,
}: Props) {
  const [pending, setPending] = useState("");
  const [custom, write] = useState(false);
  const [draft, setDraft] = useState("");
  const [attachment, attach] = useState<Source | "">("");
  const [error, report] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const sending = useRef(false);
  const state = progress(turns);
  const ended = state.outcome !== "talking";
  const options = choices(story, turns, pins);

  useEffect(() => {
    if (pins.length) {
      write(false);
      attach(pins[0] ?? "");
    }
  }, [pins]);

  useEffect(() => {
    if (log.current)
      log.current.scrollTop = history ? 0 : log.current.scrollHeight;
  }, [history, turns, pending, custom]);

  async function send(input: ChatRequest["move"]) {
    if (sending.current || ended || !input.line.trim()) return;
    sending.current = true;
    setPending(input.line);
    report("");
    try {
      const preset = input.tone && { ...input, tone: input.tone };
      const final =
        preset && progress([...turns, preset]).outcome !== "talking";
      const [ai] = await Promise.all([
        enabled && !final
          ? generate(requestFor(story, turns, input)).catch(() => undefined)
          : undefined,
        new Promise((resolve) => setTimeout(resolve, 440)),
      ]);
      if (!ai && !preset) {
        report(
          "Gemini didn’t answer. Your draft is here. Retry or pick a reply.",
        );
        return;
      }
      if (enabled && !final && !ai)
        report("Gemini unavailable. Using a written reply.");
      const move: Move = preset ?? { ...input, tone: ai?.tone ?? "ask" };
      const turn = respond(story, turns, move, ai?.reply);
      setTurns([...turns, turn]);
      setDraft("");
      attach("");
      write(false);
    } finally {
      sending.current = false;
      setPending("");
    }
  }

  return (
    <>
      <div class="contact">
        <img class="portrait" src="/art/mira.svg" alt="" />
        <div>
          <h2>Mira</h2>
          <small class={state.outcome === "left" ? "offline" : "online"}>
            {state.outcome === "left"
              ? "Offline"
              : pending
                ? "Typing…"
                : enabled
                  ? "Online · Gemini"
                  : "Online"}
          </small>
        </div>
        <button
          type="button"
          class="history"
          onClick={() => setHistory(!history)}
        >
          {history ? (
            <>
              <ArrowLeft size={16} />
              Tonight
            </>
          ) : (
            <>
              <Clock3 size={16} />
              Earlier
            </>
          )}
        </button>
      </div>
      {history ? (
        <>
          <div class="thread">
            <div class="stamp">Yesterday</div>
            {story.history.map((line, i) => (
              <Bubble key={line} you={i === 1} line={line} />
            ))}
          </div>
          <div class="composer saved-history">
            <SaveClue source="history" pins={pins} pin={pin} />
          </div>
        </>
      ) : (
        <>
          <div
            ref={log}
            class="thread"
            role="log"
            aria-label="Tonight’s chat"
            aria-live="polite"
          >
            <div class="stamp">Today · 9:42 pm</div>
            <Bubble you line={story.opener} />
            <Bubble line="it’s fine." />
            <Bubble line="really. don’t worry about it." />
            {turns.map((turn) => (
              <div key={turn} class="exchange">
                <Bubble you line={turn.line} />
                <Bubble line={turn.reply} />
              </div>
            ))}
            {state.outcome === "open" && connected(story, state.discussed) && (
              <Bubble line={story.connection.followUp} />
            )}
            {pending && (
              <>
                <Bubble you line={pending} />
                <div class="bubble typing">•••</div>
              </>
            )}
          </div>
          {ended ? (
            <div class="composer ending">
              <h3 aria-live="polite">
                {state.outcome === "open" ? (
                  <>
                    <Heart fill="#fa92a5" />
                    Mira opened up
                  </>
                ) : (
                  "Mira left the chat"
                )}
              </h3>
              <div>
                <button class="history" type="button" onClick={restart}>
                  <RotateCcw size={16} />
                  Replay
                </button>
                <button class="action" type="button" onClick={next}>
                  Next night
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>
          ) : (
            <div class="composer">
              <div class="prompt">
                <span>{custom ? "Write a reply" : "Choose a reply"}</span>
                {enabled && (
                  <button
                    type="button"
                    disabled={!!pending}
                    onClick={() => write(!custom)}
                  >
                    <Pencil size={14} />
                    {custom ? "Pick a reply" : "Write your own"}
                  </button>
                )}
              </div>
              {error && (
                <small role="status" class="error">
                  {error}
                </small>
              )}
              {custom ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    send({ line: draft.trim(), clue: attachment || undefined });
                  }}
                >
                  <small>
                    Gemini receives your game chat. Keep it fictional.
                  </small>
                  {pins.length > 0 && (
                    <select
                      aria-label="Mention a clue"
                      value={attachment}
                      onChange={(e) =>
                        attach(e.currentTarget.value as Source | "")
                      }
                    >
                      <option value="">No clue attached</option>
                      {pins.map((source) => (
                        <option key={source} value={source}>
                          {story.clues[source].title}
                        </option>
                      ))}
                    </select>
                  )}
                  <div class="draft">
                    <input
                      aria-label="Your reply"
                      placeholder="Message Mira…"
                      maxLength={240}
                      disabled={!!pending}
                      value={draft}
                      onInput={(e) => setDraft(e.currentTarget.value)}
                    />
                    <button
                      type="submit"
                      class="action"
                      disabled={!!pending || !draft.trim()}
                      aria-label="Send reply"
                    >
                      <SendHorizontal size={20} />
                    </button>
                  </div>
                </form>
              ) : (
                <div class="replies">
                  {options.map((move) => (
                    <button
                      type="button"
                      class={move.clue ? "line evidence" : "line"}
                      key={move.line}
                      disabled={!!pending}
                      onClick={() => send(move)}
                    >
                      {move.clue && <Pin size={15} />}
                      {move.line}
                      <ArrowRight size={16} />
                    </button>
                  ))}
                  {!pins.length && turns.length > 0 && (
                    <small>
                      Save a clue from Earlier, Loop or Files to unlock a reply.
                    </small>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}
