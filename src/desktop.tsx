import { ChevronDown, CircleQuestionMark, Wifi, X } from "lucide-preact";
import { render } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { type App, Apps } from "./apps";
import { Chat } from "./chat";
import { progress, type Turn } from "./game";
import message from "./message.svg";
import { type Source, type Story, stories } from "./stories";
import "./desktop.css";
import "./apps.css";

const shortcuts = ["Messages", "Loop", "Files", "Notes"] as const;
const phone = window.matchMedia("(max-width: 850px)");

type Actions = { help: () => void; exit: () => void };

export function openDesktop(
  root: HTMLElement,
  help: Actions["help"],
  exit: Actions["exit"],
) {
  render(
    <Desktop
      help={help}
      exit={() => {
        render(null, root);
        exit();
      }}
    />,
    root,
  );
}

function Desktop({ help, exit }: Actions) {
  const [session, setSession] = useState({ story: stories[0], run: 0 });
  const [enabled, setEnabled] = useState(false);
  const menu = useRef<HTMLDialogElement>(null);
  const index = stories.indexOf(session.story);
  useEffect(() => {
    fetch("/api/gemini")
      .then((r) => r.json())
      .then((data) => setEnabled(data.enabled === true))
      .catch(() => setEnabled(false));
  }, []);

  function start(story: Story) {
    menu.current?.close();
    setSession({ story, run: session.run + 1 });
  }

  return (
    <main class="desktop">
      <header class="system-bar">
        <div class="brand">
          <img width="30" src={message} alt="" /> It's Fine
        </div>
        <button
          type="button"
          class="night-menu"
          aria-haspopup="dialog"
          onClick={() => menu.current?.showModal()}
        >
          Night 0{index + 1}
          <ChevronDown size={16} />
        </button>
        <button
          type="button"
          class="help"
          aria-label="How to play"
          onClick={help}
        >
          <CircleQuestionMark size={19} />
          <span>How to play</span>
        </button>
        <Wifi size={18} aria-hidden="true" />
        <time>
          <span>{session.story.date}</span> 9:42 pm
        </time>
      </header>
      <Room
        key={session.run}
        story={session.story}
        enabled={enabled}
        restart={() => start(session.story)}
        next={() => start(stories[index + 1] ?? stories[0])}
      />
      <dialog ref={menu} class="night-picker" aria-labelledby="choose-night">
        <h2 id="choose-night">Choose a night</h2>
        <p>Starting a night or returning to the title ends this run.</p>
        {stories.map((option, i) => (
          <button
            key={option.id}
            class="line"
            type="button"
            onClick={() => start(option)}
          >
            <b>0{i + 1}</b> {option.name}{" "}
            {option === session.story ? "(restart)" : ""}
          </button>
        ))}
        <div class="picker-actions">
          <button type="button" onClick={exit}>
            Back to title
          </button>
          <button
            type="button"
            class="action"
            onClick={() => menu.current?.close()}
          >
            Resume
          </button>
        </div>
      </dialog>
    </main>
  );
}

type RoomProps = {
  story: Story;
  enabled: boolean;
  restart: () => void;
  next: () => void;
};

function Room({ story, enabled, restart, next }: RoomProps) {
  const [panel, setPanel] = useState<App | null>(phone.matches ? null : "Loop");
  const [pins, setPins] = useState<Source[]>([]);
  const [history, setHistory] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const chat = useRef<HTMLElement>(null);
  const companion = useRef<HTMLElement>(null);

  useEffect(() => {
    chat.current?.focus();
  }, []);

  function activate(app: App | null) {
    setPanel(app);
    requestAnimationFrame(() => (app ? companion : chat).current?.focus());
  }

  function pin(source: Source) {
    setPins((old) => [source, ...old.filter((item) => item !== source)]);
    setHistory(false);
    if (phone.matches) setPanel(null);
    requestAnimationFrame(() => chat.current?.focus());
  }

  return (
    <div class={`workspace ${panel ? "paired" : "solo"}`}>
      <nav class="dock" aria-label="Desktop apps">
        {shortcuts.map((app) => (
          <button
            type="button"
            key={app}
            aria-pressed={app === (panel ?? "Messages")}
            onClick={() => activate(app === "Messages" ? null : app)}
          >
            <img
              src={
                app === "Messages" ? message : `/art/${app.toLowerCase()}.svg`
              }
              alt=""
            />
            {app}
            {app === "Notes" && pins.length > 0 && (
              <span class="badge" aria-hidden="true">
                {pins.length}
              </span>
            )}
          </button>
        ))}
      </nav>
      <section
        tabIndex={-1}
        ref={chat}
        class="window messenger"
        aria-label="Messages"
      >
        <div class="bar">
          <img alt="" src={message} />
          Messages
          <button
            type="button"
            class="clue-count"
            onClick={() => activate("Notes")}
          >
            <img src="/art/notes.svg" alt="" />
            {pins.length}/3 clues
          </button>
        </div>
        <Chat
          story={story}
          pins={pins}
          pin={pin}
          history={history}
          setHistory={setHistory}
          enabled={enabled}
          restart={restart}
          next={next}
          turns={turns}
          setTurns={setTurns}
        />
      </section>
      {panel && (
        <section
          tabIndex={-1}
          class={`window companion ${panel.toLowerCase()}`}
          ref={companion}
          aria-label={panel}
        >
          <div class="bar">
            <img src={`/art/${panel.toLowerCase()}.svg`} alt="" />
            {panel}
            <button
              aria-label={`Close ${panel}`}
              class="close"
              type="button"
              onClick={() => activate(null)}
            >
              <X size={18} />
            </button>
          </div>
          <Apps
            story={story}
            app={panel}
            pins={pins}
            pin={pin}
            discussed={[...progress(turns).discussed]}
            explore={(source) => {
              if (source === "history") {
                setHistory(true);
                activate(null);
              } else activate(source === "files" ? "Files" : "Loop");
            }}
          />
        </section>
      )}
    </div>
  );
}
