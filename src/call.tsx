import {
  Captions,
  Mic,
  MicOff,
  NotebookPen,
  Phone,
  PhoneOff,
  Repeat2,
} from "lucide-preact";
import { createPortal } from "preact/compat";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import type { Battery } from "./energy";
import { newId, play } from "./play";
import "./call.css";

type Props = {
  name: "Mira" | "Pippin";
  battery: Battery;
  openNotes: () => void;
  answer: (line: string) => { reply: string; ended: boolean };
  onHangup: () => void;
};

type LocalOptions = { langs: string[]; processLocally: true };
type Recognizer = {
  processLocally: boolean;
  continuous: boolean;
  lang: string;
  start(): void;
  abort(): void;
  onspeechstart(): void;
  onspeechend(): void;
  onresult(event: {
    resultIndex: number;
    results: SpeechRecognitionResultList;
  }): void;
  onerror(event: { error: string }): void;
  onend(): void;
};
type Recognition = {
  new (): Recognizer;
  available(options: LocalOptions): Promise<string>;
  install?(options: LocalOptions): Promise<boolean>;
};

const options: LocalOptions = { langs: ["en-US"], processLocally: true };
const unavailable =
  "Local English speech isn’t available here. You can keep typing in Messages.";
const exhausted =
  "Call ended. Live speech is unavailable. You can keep typing in Messages.";
type View = {
  mode: "setup" | "listening" | "paused" | "muted" | "closed";
  message: string;
  install: boolean;
  busy: boolean;
  speaking: string;
  canRepeat: boolean;
  final: boolean;
  seconds: number;
};
const initial: View = {
  mode: "setup",
  message: "",
  install: false,
  busy: false,
  speaking: "",
  canRepeat: false,
  final: false,
  seconds: 0,
};

// Nothing in this controller is serialized. Only the current spoken reply is
// retained for Repeat, and it is cleared at hang-up.
function controller(props: () => Props, render: (view: View) => void) {
  let view = initial;
  const session = newId();
  let recognition: Recognition;
  let mic: Recognizer | undefined;
  let voice: SpeechSynthesisVoice | undefined;
  let output: SpeechSynthesisUtterance | undefined;
  let lastReply = "";
  let stopped = false;
  let quiet = 0;
  let clock = 0;
  let speechSince: number | null = null;
  let elapsed = 0;
  let billing = false;
  let metered = false;
  function change(fields: Partial<View>) {
    if (stopped) return;
    view = { ...view, ...fields };
    render(view);
  }

  function sample() {
    if (speechSince !== null) {
      const now = performance.now();
      elapsed += now - speechSince;
      speechSince = now;
    }
    if (!billing && elapsed >= 5_000) {
      elapsed -= 5_000;
      metered = billing = true;
      void play({ action: "voice", id: newId(), session }).then((result) => {
        billing = false;
        if (stopped) {
          void play({ action: "end", id: session });
          return;
        }
        if (!result?.battery.canCall) shutdown(exhausted);
      });
    }
    const seconds = Math.floor(elapsed / 1_000);
    if (view.seconds !== seconds) change({ seconds });
  }
  function speech(active: boolean) {
    sample();
    speechSince = active ? performance.now() : null;
  }
  function disconnectMic() {
    window.clearTimeout(quiet);
    const active = mic;
    mic = undefined;
    if (active) {
      speech(false);
      active.abort();
    }
  }
  function silence() {
    if (!output) return;
    output = undefined;
    speech(false);
    window.speechSynthesis.cancel();
  }
  function shutdown(message?: string) {
    if (stopped) return;
    disconnectMic();
    silence();
    window.clearInterval(clock);
    lastReply = "";
    if (message) change({ ...initial, mode: "closed", message });
    stopped = true;
    if (metered && !billing) void play({ action: "end", id: session });
  }
  function hangup() {
    shutdown();
    props().onHangup();
  }
  function pause() {
    disconnectMic();
    change({ mode: "paused" });
  }
  function idleTimer() {
    window.clearTimeout(quiet);
    quiet = window.setTimeout(pause, 30_000);
  }

  function listen() {
    if (stopped || mic || output) return;
    try {
      const input = new recognition();
      if (!("processLocally" in input)) return shutdown(unavailable);
      input.processLocally = true;
      if (!input.processLocally) return shutdown(unavailable);
      input.continuous = true;
      input.lang = "en-US";
      input.onspeechstart = () => {
        if (mic !== input) return;
        window.clearTimeout(quiet);
        speech(true);
      };
      input.onspeechend = () => {
        if (mic !== input) return;
        speech(false);
        idleTimer();
      };
      input.onresult = ({ resultIndex, results }) => {
        if (mic !== input) return;
        const result = results[resultIndex];
        const line = result?.[0]?.transcript.trim();
        if (!result?.isFinal || !line || !props().battery.canCall) return;
        if (
          lastReply &&
          /^(?:please )?(?:repeat|say (?:it|that) again|come again|can you repeat that)\b/i.test(
            line,
          )
        ) {
          say(lastReply, false);
          return;
        }
        const { reply, ended } = props().answer(line);
        if (reply) say(reply, ended);
        else hangup();
      };
      input.onend = () => {
        if (mic === input) pause();
      };
      input.onerror = ({ error }) => {
        if (mic !== input) return;
        if (error === "no-speech") return pause();
        shutdown(
          error === "not-allowed"
            ? "Microphone access was denied. You can keep typing in Messages."
            : "The microphone disconnected. You can keep typing in Messages.",
        );
      };
      mic = input;
      change({ mode: "listening", message: "", busy: false });
      input.start();
      if (mic === input) idleTimer();
    } catch {
      shutdown(unavailable);
    }
  }
  function say(reply: string, final: boolean) {
    // Keep the recognizer from hearing the speakers. Interrupt resumes the
    // microphone immediately, even in the middle of a long answer.
    disconnectMic();
    silence();
    if (!voice?.localService) return shutdown(unavailable);
    lastReply = reply;
    const utterance = new SpeechSynthesisUtterance(reply);
    output = utterance;
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = props().name === "Mira" ? 0.97 : 1.06;
    utterance.onstart = () => {
      if (output === utterance) speech(true);
    };
    utterance.onend = () => {
      if (output !== utterance) return;
      output = undefined;
      speech(false);
      change({ speaking: "" });
      if (final) hangup();
      else if (view.mode === "listening") listen();
    };
    utterance.onerror = () => {
      if (output === utterance) shutdown(unavailable);
    };
    change({ speaking: reply, canRepeat: true, final });
    window.speechSynthesis.speak(utterance);
  }

  async function start() {
    if (view.busy || stopped || !props().battery.canCall) return;
    change({ busy: true, message: "Checking local speech tools…" });
    try {
      const browser = window as Window & {
        SpeechRecognition?: Recognition;
        webkitSpeechRecognition?: Recognition;
      };
      const engine =
        browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
      const voices = window.speechSynthesis
        ?.getVoices()
        .filter((v) => v.localService && /^en\b/i.test(v.lang));
      voice = voices?.[props().name === "Mira" ? 0 : 1] ?? voices?.[0];
      if (!voice || !engine?.available || !window.SpeechSynthesisUtterance)
        return change({ busy: false, message: unavailable });
      recognition = engine;
      if (view.install) {
        change({ message: "Installing the English speech pack…" });
        const installed = await engine.install?.(options);
        return change({
          busy: false,
          install: false,
          message: installed
            ? "English speech is ready. Start your call when you like."
            : unavailable,
        });
      }
      const status = await engine.available(options);
      if (stopped || !props().battery.canCall) return;
      if (status !== "available") {
        const install = status === "downloadable" && !!engine.install;
        return change({
          busy: false,
          install,
          message: install
            ? "Your browser needs to download an English speech pack first."
            : status === "downloading"
              ? "The English speech pack is downloading. Try again in a moment."
              : unavailable,
        });
      }
      clock = window.setInterval(sample, 200);
      listen();
    } catch {
      change({ busy: false, install: false, message: unavailable });
    }
  }
  return {
    start,
    shutdown,
    hangup,
    mute() {
      if (view.mode === "listening") {
        disconnectMic();
        change({ mode: "muted" });
      } else {
        change({ mode: "listening" });
        listen();
      }
    },
    repeat() {
      if (lastReply && !view.final) say(lastReply, false);
    },
    interrupt() {
      silence();
      change({ speaking: "" });
      if (view.mode === "listening") listen();
    },
  };
}

export function Call(props: Props) {
  const { name, battery, openNotes } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const current = useRef(props);
  current.current = props;
  const [captions, setCaptions] = useState(false);
  const [view, setView] = useState(initial);
  const [call] = useState(() => controller(() => current.current, setView));
  useLayoutEffect(() => {
    dialog.current?.showModal();
    window.speechSynthesis?.getVoices();
    const offline = () =>
      call.shutdown("Connection lost. You can keep typing in Messages.");
    window.addEventListener("pagehide", call.hangup);
    window.addEventListener("offline", offline);
    return () => {
      window.removeEventListener("pagehide", call.hangup);
      window.removeEventListener("offline", offline);
      call.shutdown();
    };
  }, [call]);
  useLayoutEffect(() => {
    if (!battery.canCall && view.mode !== "setup") call.shutdown(exhausted);
  }, [battery.canCall, view.mode, call]);
  const seconds = Math.max(0, battery.energy * 5 - view.seconds);
  const mute =
    view.mode === "muted"
      ? "Unmute"
      : view.mode === "paused"
        ? "Resume"
        : "Mute";
  const status =
    view.mode === "muted"
      ? "Muted"
      : view.mode === "paused"
        ? "Paused"
        : view.speaking
          ? "Speaking · Mic off"
          : "Mic on";
  return createPortal(
    view.mode === "setup" ? (
      <dialog
        ref={dialog}
        class="call-dialog"
        aria-label={`Call ${name}`}
        onCancel={call.hangup}
      >
        <h2 class="bar">
          <Phone size={17} /> Call {name}
        </h2>
        <div class="dialog-body">
          <p>
            Calls aren’t saved. Want to remember something? Jot it down in
            Notes.
          </p>
          <p>
            Speech stays on this device. Your browser needs microphone access
            and local English speech tools. Five seconds of speech uses one
            energy.
          </p>
          <p role="status">
            {battery.canCall
              ? view.message
              : "Speech is unavailable. You can still type in Messages."}
          </p>
          <div class="dialog-actions">
            <button type="button" onClick={call.hangup}>
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                call.hangup();
                openNotes();
              }}
            >
              Open Notes first
            </button>
            <button
              type="button"
              disabled={!battery.canCall || view.busy}
              onClick={call.start}
            >
              {view.install ? "Install English pack" : "Start call"}
            </button>
          </div>
        </div>
      </dialog>
    ) : (
      <section aria-label={`Call with ${name}`} class="voice-bar">
        {view.mode === "closed" ? (
          <>
            <p role="status">{view.message}</p>
            <button type="button" onClick={call.hangup}>
              Dismiss
            </button>
          </>
        ) : (
          <>
            <div class="call-state">
              <b>{name}</b> · {status}{" "}
              <span data-low={seconds <= 10}>
                {seconds <= 10 ? "Ending soon · " : ""}
                {Math.floor(seconds / 60)}:
                {String(seconds % 60).padStart(2, "0")} speech left
              </span>
            </div>
            <div class="voice-controls">
              <button
                type="button"
                title={mute}
                aria-label={mute}
                onClick={call.mute}
                disabled={view.final}
              >
                {mute === "Mute" ? <Mic size={18} /> : <MicOff size={18} />}{" "}
                {mute}
              </button>
              {view.speaking ? (
                <button
                  type="button"
                  disabled={view.final}
                  onClick={call.interrupt}
                >
                  Interrupt
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!view.canRepeat}
                  title="Repeat"
                  aria-label="Repeat"
                  onClick={call.repeat}
                >
                  <Repeat2 size={18} />
                </button>
              )}
              <button
                type="button"
                aria-label="Live captions"
                aria-pressed={captions}
                title="Live captions"
                onClick={() => setCaptions(!captions)}
              >
                <Captions size={18} />
              </button>
              <button
                type="button"
                aria-label="Open Notes"
                title="Open Notes"
                onClick={openNotes}
              >
                <NotebookPen size={18} />
              </button>
              <button
                type="button"
                class="end-call"
                title="End call"
                aria-label="End call"
                onClick={call.hangup}
              >
                <PhoneOff size={18} />
              </button>
            </div>
            {captions && view.speaking && (
              <p class="call-caption" role="status">
                {view.speaking}
              </p>
            )}
          </>
        )}
      </section>
    ),
    document.body,
  );
}
