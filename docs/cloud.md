# Cloud saves

Guests can play and save without Supabase. To continue on another device, sign in with the same email on both devices and open **Continue**. Saving, syncing and loading work at zero energy.

## Set up the server

1. In the `larpathon` Supabase project, run the [game saves migration](../supabase/migrations/202612220001_game_saves.sql) once. The Data API must expose the `public` schema. The migration creates `game_saves`, grants access to authenticated players, and uses [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security) to limit each player to their own rows.
2. Enable email sign-in and allow new accounts. Put `{{ .Token }}` in both the **Magic link or OTP** and **Confirm sign up** email templates so players can enter a code in the game. See [Supabase email codes](https://supabase.com/docs/guides/auth/auth-email-passwordless). Set up [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) for delivery outside the project team.
3. In your local `.env`, set `SUPABASE_URL` to the project URL and `SUPABASE_ANON_KEY` to its [publishable key](https://supabase.com/docs/guides/getting-started/api-keys). A legacy anonymous key also works. Both settings are visible in the browser through `/api/play`. Never use a secret or service role key.
4. Restart the [game server](../README.md). Choose **Cloud saves** on the title screen or **Start → Cloud saves** during play. Save before switching accounts because signing in or out closes the current game.

## What gets saved

**Cloud saves include chats, unsent drafts and private Notes.** Each playthrough has an autosave and a separate manual checkpoint. They contain the story, files, windows and relationship state. Call audio, transcripts, captions, recaps, account credentials and battery usage stay out of the snapshots.

Signing in leaves guest stories in this browser. Select the guest checkpoints you want under **Copy guest saves**, then choose **Copy selected saves**. The originals remain available when you sign out. Copies get new playthrough IDs, so importing a checkpoint again creates another copy.

The browser keeps your session, cached saves and pending changes in local storage. Signing out hides account saves in the game and pauses their uploads. People who can inspect the same browser profile can read local data. Use separate profiles on shared computers. Clearing site data removes guest saves and any changes that have yet to sync.

## When devices disagree

- **Saved to cloud** means Supabase confirmed the write. **Sync pending** means this browser has a local copy. Another device will still see the last synced version. Keep the site data and reconnect with the same account. **Sync now** retries immediately.
- Updates and deletions check the revision in the database. If two devices edit the same checkpoint, **Continue** shows the cloud version and a **Conflict copy** with its own save time. Further edits on the device that lost the race follow that copy. If a stale deletion conflicts with a newer version, the newer save survives.
- If the browser refuses a local write, the previous checkpoint stays intact. Free storage and choose **Retry** before closing the game.

## Verify the setup

Run `npm test -- tests/cloud.spec.ts` for [browser tests](../tests/cloud.spec.ts) with simulated accounts, storage responses and network failures. They require no project credentials. To check database permissions separately, run the [SQL smoke test](../supabase/tests/game_saves.sql) in a disposable Supabase development database after the migration. It creates two temporary users, exercises owner permissions, anonymous access and stale revisions, and rolls back the transaction.
