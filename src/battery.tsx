import type { Battery } from "./energy";
import "./battery.css";

function status(battery: Battery, live: boolean) {
  if (live && battery.available) return "Live replies on";
  if (battery.available) return "Live replies available";
  return "Live replies unavailable";
}

export function BatteryButton({
  battery,
  live,
  open,
}: {
  battery: Battery;
  live: boolean;
  open: () => void;
}) {
  const { energy } = battery;
  const title = `Social Battery · ${energy}/100 · ${status(battery, live)}`;
  return (
    <button
      type="button"
      class="battery-button"
      aria-label={title}
      title={title}
      aria-haspopup="dialog"
      onClick={open}
    >
      <span class="battery-icon" data-low={energy <= 20} aria-hidden="true">
        <i style={{ width: `${energy}%` }} />
      </span>
      <span class="battery-words">Social Battery</span>
      <strong>{energy}</strong>
      <span
        class={`battery-dot ${battery.available ? (live ? "on" : "ready") : ""}`}
      />
    </button>
  );
}

export function BatteryPanel({
  battery,
  gemini,
  live,
  enable,
  save,
  close,
}: {
  battery: Battery;
  live: boolean;
  gemini: boolean;
  enable: (state: boolean) => void;
  save?: () => void;
  close: () => void;
}) {
  const { energy, available, retryAt } = battery;
  return (
    <>
      <div class="energy-total">
        {/* A string makes Preact set the attribute even at the meter's default 0. */}
        <meter
          min={0}
          max={100}
          value={String(energy)}
          low={21}
          high={100}
          optimum={100}
          aria-label="Energy"
        />
        <b>{energy} / 100</b>
      </div>
      <p>
        {status(battery, live)}
        {!available && retryAt && retryAt > Date.now() && (
          <> · Check again around {new Date(retryAt).toLocaleTimeString()}</>
        )}
      </p>
      <p>
        Energy is shared across all nights and friends. It returns as the game
        server frees up capacity, even while you’re away.
      </p>
      <dl class="costs">
        <dt>Prepared nights and regular chat</dt>
        <dd>Free</dd>
        <dt>New story variation</dt>
        <dd>10</dd>
        <dt>Live reply to a burst of messages</dt>
        <dd>5</dd>
        <dt>5 seconds of speech</dt>
        <dd>1</dd>
      </dl>
      <p>
        {gemini
          ? "Gemini receives sent messages and up to five recent live exchanges with that friend. API charges may apply."
          : "Live replies use the game’s local story engine."}{" "}
        Turn live replies off for free chat.
      </p>
      <label>
        <input
          type="checkbox"
          checked={live}
          disabled={!available && !live}
          onChange={() => enable(!live)}
        />{" "}
        Use live replies for all friends
      </label>
      {save && (
        <div class="dialog-actions">
          <button type="button" onClick={close}>
            Keep playing
          </button>
          <button type="button" onClick={save}>
            Save &amp; Quit
          </button>
        </div>
      )}
    </>
  );
}
