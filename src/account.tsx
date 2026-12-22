import { useEffect, useRef, useState } from "preact/hooks";
import {
  cloudAvailable,
  emailAddress,
  pendingCount,
  sendCode,
  signIn,
  signOut,
  subscribeCloud,
  syncCloud,
} from "./cloud";
import { copyGuests, guestSaves } from "./saves";
import { stories } from "./stories";
import "./account.css";

export function Account({ playing }: { playing: boolean }) {
  const [, refresh] = useState(0);
  useEffect(() => subscribeCloud(() => refresh((n) => n + 1)), []);
  if (!cloudAvailable())
    return (
      <p>
        Cloud saves aren’t set up on this server. You can still save and
        continue in this browser.
      </p>
    );
  const email = emailAddress();
  return (
    <div class="account">
      <p>
        Cloud saves include chats, unsent drafts and private Notes. Guests save
        only in this browser.
      </p>
      {playing && (
        <p>
          Changing accounts returns you to the title screen. Save your game
          first.
        </p>
      )}
      {email ? <ManageSaves key={email} email={email} /> : <SignIn />}
    </div>
  );
}

function SignIn() {
  const [email, changeEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const code = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (sent) code.current?.focus();
  }, [sent]);
  async function submit() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (!sent) {
        await sendCode(email.trim());
        setSent(true);
      } else await signIn(email.trim(), code.current?.value.trim() ?? "");
    } catch {
      setError(
        sent
          ? "Couldn’t sign in. Check the code, connection and browser storage."
          : "Couldn’t send a code. Check your connection and try again in a minute.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <fieldset>
        <legend>Sign in for cloud saves</legend>
        <label class="account-input">
          Email address
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            readOnly={sent || busy}
            onInput={(event) => changeEmail(event.currentTarget.value)}
          />
        </label>
        {sent ? (
          <label class="account-input">
            Code from your email
            <input
              ref={code}
              required
              inputMode="numeric"
              autoComplete="one-time-code"
            />
          </label>
        ) : (
          <small>
            We’ll send a one-time code and create an account if you’re new.
          </small>
        )}
        <div class="account-actions">
          <button class="action" disabled={busy} type="submit">
            {busy ? "Please wait…" : sent ? "Sign in" : "Send code"}
          </button>
          {sent && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setSent(false);
                setError("");
              }}
            >
              Start over
            </button>
          )}
        </div>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

function ManageSaves({ email }: { email: string }) {
  const [guests] = useState(guestSaves);
  const [selected, select] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = pendingCount();
  async function sync(copy: boolean) {
    if (copy) {
      const chosen = guests.filter((save) =>
        selected.includes(save.id + save.kind),
      );
      if (!copyGuests(chosen)) {
        setStatus(
          "Couldn’t copy every save. Check browser storage. Your guest saves are unchanged.",
        );
        return;
      }
      select([]);
    }
    setBusy(true);
    setStatus("Syncing…");
    const ok = await syncCloud();
    setStatus(
      ok
        ? copy
          ? "Saved to cloud"
          : "Sync complete"
        : "Sync paused. Check your connection and try again.",
    );
    setBusy(false);
  }
  return (
    <>
      <p>
        Signed in as <strong>{email}</strong>
      </p>
      {pending > 0 && (
        <p>
          Saved on this device · Sync pending. Sign back in here to finish
          uploading if you sign out now.
        </p>
      )}
      <div class="account-actions">
        <button type="button" disabled={busy} onClick={() => void sync(false)}>
          Sync now
        </button>
        <button type="button" onClick={signOut}>
          Sign out
        </button>
      </div>
      {guests.length > 0 && (
        <fieldset>
          <legend>Copy guest saves</legend>
          <small>
            Choose what to copy to your account. The originals stay in this
            browser.
          </small>
          {guests.map((save) => {
            const id = save.id + save.kind;
            return (
              <label key={id}>
                <input
                  type="checkbox"
                  checked={selected.includes(id)}
                  onChange={(event) =>
                    select(
                      event.currentTarget.checked
                        ? [...selected, id]
                        : selected.filter((key) => key !== id),
                    )
                  }
                />
                <span>
                  Mira ·{" "}
                  {stories.find((story) => story.id === save.night)?.name}
                  {save.variation && " · Variation"}
                  <small>
                    {save.kind === "auto" ? "Autosave" : "Manual"} ·{" "}
                    {new Date(save.time).toLocaleString()}
                  </small>
                </span>
              </label>
            );
          })}
          <button
            type="button"
            class="action"
            disabled={!selected.length || busy}
            onClick={() => void sync(true)}
          >
            Copy selected saves
          </button>
        </fieldset>
      )}
      <div role="status">{status}</div>
    </>
  );
}
