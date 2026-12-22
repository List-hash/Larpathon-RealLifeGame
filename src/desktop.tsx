import {
  ChevronDown,
  CircleHelp,
  Cloud,
  Save as Disk,
  FolderOpen,
  LogOut,
  Minus,
  Play,
  Settings,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-preact";
import { type ComponentChildren, render } from "preact";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "preact/hooks";
import { Account } from "./account";
import { Apps, initialAppState } from "./apps";
import { BatteryButton, BatteryPanel } from "./battery";
import { Chat } from "./chat";
import { signedIn, subscribeCloud, syncCloud } from "./cloud";
import type { Battery, LiveIssue, Variation } from "./energy";
import type { Contact } from "./friends";
import { fileView, folderName, initialFiles } from "./library";
import message from "./message.svg";
import { isVariation, newId, play, settle, useService } from "./play";
import {
  loadSaves,
  removeSave,
  type Save,
  type Snapshot,
  saveGame,
  saveLocation,
  trackPlaythrough,
} from "./saves";
import { type Story, stories } from "./stories";
import { type AppId, WindowManager } from "./windows";
import "./desktop.css";
import "./apps.css";

const icons = {
  Messages: message,
  Loop: "/art/loop.svg",
  Files: "/art/files.svg",
  Notes: "/art/notes.svg",
};
const apps = Object.keys(icons) as (keyof typeof icons)[];
const windowIcons = {
  ...icons,
  "Files 2": icons.Files,
  Photos: "/art/files.svg",
};
const wallpapers = ["Hills", "Moonlight", "Skyline", "Classic"] as const;
type Wallpaper = (typeof wallpapers)[number];
type SystemDialog =
  | "How to play"
  | "Settings"
  | "Continue"
  | "Choose a night"
  | "Social Battery"
  | "Cloud saves"
  | "Sync pending"
  | "New variation";
type Session = { snapshot: Snapshot; launch?: AppId };

export function openDesktop(root: HTMLElement) {
  render(<Desktop />, root);
}

let audio: AudioContext | undefined;
function chime() {
  if (!window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === "suspended") void audio.resume();
  const now = audio.currentTime;
  for (const [offset, pitch] of [
    [0, 784],
    [0.09, 1046],
  ] as const) {
    const note = audio.createOscillator();
    const gain = audio.createGain();
    note.frequency.value = pitch;
    gain.gain.setValueAtTime(0.04, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.25);
    note.connect(gain).connect(audio.destination);
    note.start(now + offset);
    note.stop(now + offset + 0.26);
  }
}

function preferences() {
  try {
    const theme =
      localStorage.getItem("its-fine.wallpaper.v2") ??
      localStorage.getItem("its-fine.wallpaper");
    return {
      wallpaper:
        theme === "Moonlight" && !localStorage.getItem("its-fine.wallpaper.v2")
          ? wallpapers[0]
          : (wallpapers.find((item) => item === theme) ?? wallpapers[0]),
      sound: localStorage.getItem("its-fine.sound") !== "off",
    };
  } catch {
    return { wallpaper: wallpapers[0], sound: true };
  }
}

function Desktop() {
  const [session, setSession] = useState<Session | null>(null);
  const [dialog, show] = useState<SystemDialog | null>(null);
  const [saves, setSaves] = useState(loadSaves);
  const {
    battery,
    cloud,
    gemini = false,
    issue,
    enabled: connected,
  } = useService();
  const available = battery.available;
  const [choice, enable] = useState<boolean | LiveIssue | undefined>(() => {
    try {
      return localStorage.getItem("its-fine.free-chat") === "on"
        ? false
        : undefined;
    } catch {
      return undefined;
    }
  });
  function chooseReplies(useLive: boolean) {
    enable(useLive);
    try {
      if (useLive) localStorage.removeItem("its-fine.free-chat");
      else localStorage.setItem("its-fine.free-chat", "on");
    } catch {
      // Keep the choice for this page if local storage is unavailable.
    }
  }
  const paused = typeof choice === "string" ? choice : undefined;
  const wantsLive = choice === true || (choice === undefined && gemini);
  const live = available && wantsLive;
  const generating = useRef<AbortController | null>(null);
  const [prefs, change] = useState(preferences);
  const [notice, notify] = useState("");
  const [failed, setFailed] = useState(false);
  const [hidden, minimize] = useState(false);
  const current = useRef<Snapshot | null>(null);
  const base =
    stories.find((s) => s.id === session?.snapshot.night) ?? stories[0];
  const variant = session?.snapshot.variation;
  const story = variant
    ? {
        ...base,
        opener: variant.opener,
        hint: variant.hint,
        invitation: variant.invitation,
        confession: variant.confession,
      }
    : base;
  const index = stories.indexOf(base);

  useEffect(() => {
    const refresh = () => setSaves(loadSaves());
    const unsubscribe = subscribeCloud((event) => {
      if (event === "account") {
        generating.current?.abort();
        current.current = null;
        setSession(null);
        show((open) => (open === "Cloud saves" ? open : null));
        setFailed(false);
        enable(false);
        void play();
      }
      if (event === "conflict") {
        notify("Both versions are saved. Choose one in Continue.");
        if (!current.current) show("Continue");
      }
      refresh();
    });
    window.addEventListener("storage", refresh);
    return () => {
      unsubscribe();
      window.removeEventListener("storage", refresh);
    };
  }, []);
  useEffect(() => {
    if (wantsLive && !available) {
      enable(issue ?? (connected ? "capacity" : "offline"));
      notify("Switched to free chat. Check Social Battery for availability.");
    }
  }, [available, wantsLive, issue, connected]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 2800);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    try {
      localStorage.setItem("its-fine.wallpaper.v2", prefs.wallpaper);
      localStorage.setItem("its-fine.sound", prefs.sound ? "on" : "off");
    } catch {
      // The desktop also works with site storage disabled.
    }
  }, [prefs]);

  function begin(
    night: Story,
    save?: Save,
    launch?: AppId,
    variation?: Variation,
  ) {
    const snapshot: Snapshot = {
      id: save?.kind === "auto" ? save.id : newId(),
      night: save?.night ?? night.id,
      variation: save?.variation ?? variation,
      apps: save?.apps ?? initialAppState,
      layout: save?.layout,
      chat: save?.chat,
    };
    if (prefs.sound) chime();
    show(null);
    minimize(false);
    setFailed(false);
    trackPlaythrough(snapshot.id);
    current.current = snapshot;
    setSession({ snapshot, launch });
  }

  function quit() {
    show(null);
    current.current = null;
    setSession(null);
    setSaves(loadSaves());
    setFailed(false);
    requestAnimationFrame(() => document.getElementById("start")?.focus());
  }

  const autosave = useCallback((snapshot: Snapshot) => {
    if (current.current?.id !== snapshot.id) return;
    current.current = snapshot;
    setFailed(!saveGame(snapshot, "auto"));
  }, []);

  async function manualSave(exit = false) {
    if (!current.current || !saveGame(current.current, "manual")) {
      setFailed(true);
      return;
    }
    setFailed(false);
    const id = current.current.id;
    const account = signedIn();
    if (account) {
      const synced = await syncCloud();
      if (id !== current.current?.id) return;
      if (!synced) {
        if (exit) show("Sync pending");
        else
          notify(
            "Saved on this device · Sync pending. Other devices will see the last synced save.",
          );
        return;
      }
    }
    if (exit) quit();
    notify(account ? "Saved to cloud" : "Saved on this device");
  }

  function toggleSound() {
    if (!prefs.sound) chime();
    change({ ...prefs, sound: !prefs.sound });
  }

  function startMenu(open: (app: AppId) => void) {
    const items = session ? (
      <>
        <button
          popovertarget="programs"
          type="button"
          onClick={() => show("Choose a night")}
        >
          <Play />
          Choose a night
        </button>
        <button
          popovertarget="programs"
          type="button"
          onClick={() => manualSave()}
        >
          <Disk />
          Save Game
        </button>
        <button
          popovertarget="programs"
          type="button"
          onClick={() => manualSave(true)}
        >
          <LogOut />
          Save &amp; Quit
        </button>
      </>
    ) : (
      <>
        <button
          popovertarget="programs"
          type="button"
          onClick={() => minimize(false)}
        >
          <img src={message} alt="" />
          It's Fine
        </button>
        {saves.length > 0 && (
          <button
            popovertarget="programs"
            type="button"
            onClick={() => show("Continue")}
          >
            <FolderOpen />
            Saved games
          </button>
        )}
      </>
    );
    return (
      <>
        <button class="start" type="button" popovertarget="programs">
          <img src="/art/pc.svg" alt="" />
          Start
        </button>
        <div id="programs" popover="auto" class="programs">
          <div class="start-banner">It's Fine</div>
          <div class="start-links">
            {apps.map((app) => (
              <button
                popovertarget="programs"
                key={app}
                type="button"
                onClick={() => open(app)}
              >
                <img src={icons[app]} alt="" />
                {app}
              </button>
            ))}
            <hr />
            {items}
            <hr />
            <button
              popovertarget="programs"
              type="button"
              onClick={() => show("Cloud saves")}
            >
              <Cloud /> Cloud saves
            </button>
            <button
              popovertarget="programs"
              type="button"
              onClick={() => show("Settings")}
            >
              <Settings />
              Settings
            </button>
            <button
              popovertarget="programs"
              type="button"
              onClick={() => show("How to play")}
            >
              <CircleHelp />
              How to play
            </button>
          </div>
        </div>
      </>
    );
  }

  const tray = (
    <>
      {session && (
        <button
          type="button"
          class="night-menu"
          aria-haspopup="dialog"
          onClick={() => show("Choose a night")}
        >
          Night 0{index + 1} <ChevronDown size={14} />
        </button>
      )}
      <BatteryButton
        battery={battery}
        live={live}
        open={() => {
          void play();
          show("Social Battery");
        }}
      />
      <div class="tray">
        <button
          type="button"
          aria-label="Settings"
          title="Settings"
          onClick={() => show("Settings")}
        >
          <Settings size={18} />
        </button>
        <button
          type="button"
          aria-label={prefs.sound ? "Mute sounds" : "Enable sounds"}
          title={prefs.sound ? "Mute sounds" : "Enable sounds"}
          onClick={toggleSound}
        >
          {prefs.sound ? <Volume2 size={19} /> : <VolumeX size={19} />}
        </button>
        <time>{session && <span>{story.date}</span>} 9:42 PM</time>
      </div>
    </>
  );

  const launch = (app: AppId) => begin(stories[0], saves[0], app);
  const next = () => begin(stories[index + 1] ?? stories[0]);
  // A fresh start uses an unplayed night first, then the least recently played.
  const played = new Set(saves.map((save) => save.night));
  const fresh =
    stories.find((s) => !played.has(s.id)) ??
    stories.find((s) => s.id === [...played].at(-1)) ??
    stories[0];
  const close = () => {
    generating.current?.abort();
    show(null);
  };
  async function newVariation() {
    if (generating.current || !battery.canGenerate) return;
    const controller = new AbortController();
    generating.current = controller;
    show("New variation");
    const id = newId();
    const night = session ? (stories[index + 1] ?? stories[0]) : fresh;
    const result = await play(
      { action: "generate", id, night: night.id },
      controller.signal,
    );
    generating.current = null;
    const generated = result?.variation;
    if (!controller.signal.aborted && isVariation(generated)) {
      begin(night, undefined, undefined, generated);
      void settle(id, true);
    } else {
      void settle(id, false);
      if (!controller.signal.aborted) {
        begin(night);
        notify("Variation unavailable. A free prepared night is open.");
      }
    }
  }
  const variationButton = (
    <button
      type="button"
      class="variation"
      disabled={!battery.canGenerate}
      onClick={newVariation}
    >
      <Sparkles size={16} /> New variation · 10 energy
    </button>
  );
  return (
    <main class="desktop" data-wallpaper={prefs.wallpaper}>
      {session ? (
        <Room
          key={session.snapshot.id}
          session={session}
          story={story}
          start={startMenu}
          tray={tray}
          sound={prefs.sound}
          enabled={live}
          gemini={gemini}
          battery={battery}
          paused={paused}
          onUnavailable={(reason) =>
            enable((mode) => (mode === false ? false : reason))
          }
          resume={() => chooseReplies(true)}
          save={autosave}
          restart={() =>
            begin(story, undefined, undefined, session.snapshot.variation)
          }
          next={next}
        />
      ) : (
        <div class="window-manager">
          <div class="workspace welcome">
            <section
              class="launcher active"
              id="title"
              hidden={hidden}
              aria-label="It's Fine"
            >
              <div class="splash">
                <h1>It's Fine</h1>
                <p>
                  Your friend says she’s fine.
                  <br />
                  You know her better than that.
                </p>
              </div>
              <div class="title-actions">
                {saves.length > 0 && (
                  <button
                    class="big-button"
                    type="button"
                    onClick={() => show("Continue")}
                  >
                    <FolderOpen />
                    Continue
                  </button>
                )}
                <button
                  class="big-button"
                  id="start"
                  aria-label="Start game"
                  type="button"
                  onClick={() => begin(fresh)}
                >
                  <Play fill="currentColor" />
                  Start game
                  <small>Free</small>
                </button>
                <button
                  class="big-button"
                  id="instructions"
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => show("How to play")}
                >
                  <CircleHelp />
                  How to play
                </button>
              </div>
              <div class="extras">
                {variationButton}
                {cloud && (
                  <button type="button" onClick={() => show("Cloud saves")}>
                    <Cloud size={16} /> Cloud saves
                  </button>
                )}
              </div>
              <div class="bar">
                <img src={message} alt="" /> It's Fine.exe
                <div class="window-controls">
                  <button
                    type="button"
                    aria-label="Minimize title"
                    onClick={() => minimize(true)}
                  >
                    <Minus size={15} />
                  </button>
                  <button
                    type="button"
                    aria-label="Close title"
                    onClick={() => minimize(true)}
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>
            </section>
            <nav class="dock" aria-label="Desktop apps">
              {apps.map((app) => (
                <button
                  type="button"
                  key={app}
                  aria-label={`Open ${app}`}
                  onClick={() => launch(app)}
                >
                  <img src={icons[app]} alt="" />
                  <span>{app}</span>
                </button>
              ))}
            </nav>
          </div>
          <nav class="taskbar" aria-label="Taskbar">
            {startMenu(launch)}
            <div class="tasks">
              <button
                type="button"
                class="task title-task"
                aria-pressed={!hidden}
                onClick={() => minimize(!hidden)}
              >
                <img src={message} alt="" />
                It's Fine
              </button>
            </div>
            {tray}
          </nav>
        </div>
      )}
      {failed ? (
        <div class="notice error" role="alert">
          Couldn’t save on this device. Check browser storage.{" "}
          <button type="button" onClick={() => manualSave()}>
            Retry
          </button>
        </div>
      ) : (
        notice && (
          <div class="notice" role="status">
            {notice}
          </div>
        )
      )}
      {dialog && (
        <Dialog title={dialog} close={close}>
          {dialog === "Cloud saves" && <Account playing={!!session} />}
          {dialog === "Sync pending" && (
            <>
              <p>
                Saved on this device · Sync pending. Other devices will see the
                last synced save until you reconnect.
              </p>
              <button type="button" onClick={quit}>
                Quit anyway
              </button>
            </>
          )}
          {dialog === "New variation" && (
            <p>Setting up tonight’s conversations…</p>
          )}
          {dialog === "Social Battery" && (
            <BatteryPanel
              gemini={gemini}
              battery={battery}
              live={live}
              enable={chooseReplies}
              close={close}
              save={
                session
                  ? () => {
                      close();
                      void manualSave(true);
                    }
                  : undefined
              }
            />
          )}
          {dialog === "How to play" && (
            <>
              <p>
                Type to Mira in <b>Messages</b>. Enter sends your reply. Shift +
                Enter starts a new line. Ask Pippin, June or Sol for their side
                of the story.
              </p>
              <p>
                Check <b>Earlier</b>, open a picture in <b>Files</b> or read a
                comment on <b>Loop</b>. Write private reminders in <b>Notes</b>.
              </p>
              <p>
                You win when your friend opens up. You lose if they leave the
                chat. Take your time.
              </p>
              <p>
                Use <b>Start</b> to save your game. <b>Night</b> lets you try a
                different story.
              </p>
            </>
          )}
          {dialog === "Settings" && (
            <>
              <fieldset>
                <legend>Wallpaper</legend>
                {wallpapers.map((name: Wallpaper) => (
                  <label key={name}>
                    <input
                      type="radio"
                      name="wallpaper"
                      checked={prefs.wallpaper === name}
                      onChange={() => change({ ...prefs, wallpaper: name })}
                    />
                    {name}
                  </label>
                ))}
              </fieldset>
              <label>
                <input
                  type="checkbox"
                  checked={prefs.sound}
                  onChange={toggleSound}
                />
                Desktop sounds
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={live}
                  disabled={!available}
                  onChange={() => chooseReplies(!live)}
                />
                Use live replies for all friends
              </label>
              <small>
                {available
                  ? gemini
                    ? "Gemini gets your sent message and up to five recent live exchanges in this chat. Each reply costs 5 energy and may use paid API quota."
                    : "Live replies use the local story server and cost 5 energy each."
                  : "Live replies unavailable."}{" "}
                Regular chat is free.
              </small>
              <p>
                Use the icon on a window’s title bar to arrange windows. Focus
                that icon and use the arrow keys to move, or Shift + arrows to
                resize.
              </p>
            </>
          )}
          {dialog === "Choose a night" && (
            <>
              <p>
                Prepared nights are free.{" "}
                {failed
                  ? "Your current game hasn’t been saved."
                  : "You can return to this game with Continue."}
              </p>
              {stories.map((option, i) => (
                <button
                  key={option.id}
                  class="line"
                  type="button"
                  onClick={() => begin(option)}
                >
                  <b>0{i + 1}</b>
                  {option.name}
                  {base === option ? " (restart)" : ""}
                </button>
              ))}
              {variationButton}
              <button class="line" type="button" onClick={quit}>
                <LogOut size={18} />
                Back to title
              </button>
            </>
          )}
          {dialog === "Continue" && (
            <SaveList
              saves={saves}
              resume={(save) => begin(story, save)}
              refresh={() => setSaves(loadSaves())}
            />
          )}
          <form method="dialog" class="dialog-actions">
            <button type="submit">
              {dialog === "How to play"
                ? "Got it"
                : dialog === "Choose a night"
                  ? "Resume"
                  : "Close"}
            </button>
          </form>
        </Dialog>
      )}
    </main>
  );
}

function SaveList({
  saves,
  resume,
  refresh,
}: {
  saves: Save[];
  resume: (save: Save) => void;
  refresh: () => void;
}) {
  const [confirm, setConfirm] = useState<Save | null>(null);
  const [error, setError] = useState(false);
  return (
    <>
      <p>
        {saves.length
          ? signedIn()
            ? "Your saved games"
            : "Saved on this device"
          : "No games saved"}
      </p>
      {saves.map((save) => (
        <div key={save.id + save.kind} class="save-row">
          <button type="button" class="line" onClick={() => resume(save)}>
            <b>
              {stories.find((story) => story.id === save.night)?.name}
              {save.variation ? " · Variation" : ""}
            </b>
            <small>
              {save.kind === "auto" ? "Autosave" : "Manual"} ·{" "}
              {new Date(save.time).toLocaleString()} · Mira{" "}
              {signedIn() && ` · ${saveLocation(save)}`}
            </small>
          </button>
          {confirm === save ? (
            <>
              <button
                type="button"
                onClick={() => {
                  if (removeSave(save)) {
                    refresh();
                    setConfirm(null);
                  } else setError(true);
                }}
              >
                Delete
              </button>
              <button type="button" onClick={() => setConfirm(null)}>
                Cancel
              </button>
            </>
          ) : (
            <button
              type="button"
              aria-label="Delete save"
              onClick={() => setConfirm(save)}
            >
              <X size={17} />
            </button>
          )}
        </div>
      ))}
      {error && <p role="alert">Unable to remove save.</p>}
    </>
  );
}

function Dialog({
  children,
  title,
  close,
}: {
  children: ComponentChildren;
  title: SystemDialog;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby="dialog-title" onClose={close}>
      <div class="bar">
        <img src={message} alt="" />
        <h2 id="dialog-title">{title}</h2>
        <div class="window-controls">
          <button
            type="button"
            aria-label={`Close ${title}`}
            onClick={() => ref.current?.close()}
          >
            <X size={16} />
          </button>
        </div>
      </div>
      <div class="dialog-body">{children}</div>
    </dialog>
  );
}

type RoomProps = {
  gemini: boolean;
  battery: Battery;
  session: Session;
  story: Story;
  enabled: boolean;
  sound: boolean;
  start: (open: (app: AppId) => void) => ComponentChildren;
  tray: ComponentChildren;
  save: (snapshot: Snapshot) => void;
  restart: () => void;
  next: () => void;
  paused?: LiveIssue;
  onUnavailable: (reason: LiveIssue) => void;
  resume: () => void;
};

function Room({
  battery,
  gemini,
  session,
  story,
  enabled,
  sound,
  start,
  tray,
  save,
  restart,
  next,
  paused,
  onUnavailable,
  resume,
}: RoomProps) {
  const { snapshot } = session;
  const [appsState, setApps] = useState(snapshot.apps);
  const [chat, setChat] = useState(snapshot.chat);
  const [layout, setLayout] = useState(snapshot.layout);
  const [active, focus] = useState<AppId | null>(
    session.launch ??
      (snapshot.layout ? (snapshot.layout.visible.at(-1) ?? null) : "Messages"),
  );
  const [unread, setUnread] = useState(0);
  const previous = useRef<number | null>(null);

  useLayoutEffect(() => {
    save({ ...snapshot, chat, layout, apps: appsState });
  }, [save, snapshot, chat, layout, appsState]);

  useEffect(() => {
    if (sound && previous.current !== null && unread > previous.current)
      chime();
    previous.current = unread;
  }, [unread, sound]);
  const openApp = useRef<((app: AppId) => void) | null>(null);
  const openChat = useRef<((name: Contact) => void) | null>(null);
  const notesClose = useRef<((close: () => void) => void) | null>(null);
  const props = {
    story,
    state: appsState,
    onChange: setApps,
    open: (app: AppId) => openApp.current?.(app),
    message: (contact: Contact) => {
      openChat.current?.(contact);
      openApp.current?.("Messages");
    },
  };
  const selected = chat?.selected ?? "Mira";
  const folderPreview = (app: "Files" | "Files 2" | "Photos") => {
    const view = fileView(appsState, app);
    const item = (appsState.disk ?? initialFiles(story)).find(
      (f) => f.id === view.item,
    );
    return item?.name ?? folderName(story, view.folder);
  };
  return (
    <WindowManager
      previews={{
        Messages: `${selected} · ${chat?.[selected]?.history ? "Earlier" : "Tonight"}${unread ? ` · ${unread} unread` : ""}`,
        Loop: appsState.loopFilter ?? story.post.handle,
        Notes:
          appsState.disk?.find((f) => f.id === appsState.noteId)?.name ??
          "Untitled.txt",
        Files: folderPreview("Files"),
        "Files 2": folderPreview("Files 2"),
        Photos: folderPreview("Photos"),
      }}
      icons={windowIcons}
      openApp={openApp}
      beforeClose={(app, close) => {
        if (app === "Notes" && notesClose.current) notesClose.current(close);
        else close();
      }}
      start={start}
      tray={tray}
      unread={unread}
      launchApp={session.launch}
      initial={snapshot.layout}
      onChange={setLayout}
      onActiveChange={focus}
    >
      {{
        Messages: (
          <Chat
            gemini={gemini}
            openChat={openChat}
            story={story}
            battery={battery}
            variation={snapshot.variation}
            openNotes={() => props.open("Notes")}
            messagesOpen={
              !layout ||
              layout.visible.includes("Messages") ||
              layout.minimized.includes("Messages")
            }
            enabled={enabled}
            active={active === "Messages"}
            initial={snapshot.chat}
            onChange={setChat}
            onUnread={setUnread}
            paused={paused}
            onUnavailable={onUnavailable}
            resume={resume}
            restart={restart}
            next={next}
          />
        ),
        Loop: <Apps app="Loop" {...props} />,
        Files: <Apps app="Files" {...props} />,
        "Files 2": <Apps app="Files 2" {...props} />,
        Photos: <Apps app="Photos" {...props} />,
        Notes: <Apps app="Notes" {...props} notesClose={notesClose} />,
      }}
    </WindowManager>
  );
}
