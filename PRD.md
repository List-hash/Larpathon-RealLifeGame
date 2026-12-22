# It's Fine

**Feature design draft · Single-player browser game**

Your friend is clearly upset and keeps saying “it’s fine.” You’re at your own fictional computer, halfway through a conversation. There’s a picture you almost deleted, an old chat you forgot about, and a mutual friend who saw part of what happened. Who do you text or call, and what do you say?

**Win** when the upset friend chooses to explain what’s really bothering them, by text or on a call. **Lose** if that friend deliberately leaves the conversation. They can still be upset when they open up. Solving their problem is optional.

This document describes the intended game. The [playable build](README.md) has four prepared nights, four contacts, optional Gemini text replies, on-device calls, a windowed desktop, Social Battery and optional cloud saves. The sections below describe the intended experience, including features still in design.

## Agreed direction

| Feature        | Player experience                                                                                                                         |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Messages       | Type freely from the keyboard. Gemini-powered friends reply in character and remember the current conversation.                           |
| Voice calls    | Call any AI friend from Messages and speak naturally. Calls leave no recording, transcript or recap. Write down details you want to keep. |
| Friends        | One upset friend anchors each game. Other friends have partial knowledge of the same situation.                                           |
| New Game       | Generate a different situation every time, with a consistent history across the desktop.                                                  |
| Files          | Browse pictures and other fictional files in any order. Work out what details mean and bring them up naturally.                           |
| Discovery      | Notice details for yourself. No highlighted clues, automatic deductions, collection checklist or required evidence.                       |
| Social Battery | Energy returns as Gemini token capacity recovers, even while the game is closed. At zero, the full game still works locally.              |
| Save progress  | Sign in to save to Supabase `larpathon` and continue on another device. Guests can save and play in the same browser.                     |
| Notes          | Start with a blank, ordinary text editor. Everything on the page comes from the player.                                                   |
| Desktop        | Open, close, move and arrange apps like normal desktop windows. Use several apps at once, including side by side.                         |

The following sections propose how these features work together. [The last strip](docs/scenarios.md) is a paper playtest with three possible explanations for the same opening.

## A few minutes of play

Jules asks, “did you keep the blurry one?” The player types “yeah, why?” Jules starts typing, stops and sends “it’s fine.”

The player drags Messages to the left, opens Pictures on the right and scrolls through five summers of photo-booth strips. Every year there’s one picture of the two of them sharing a cardboard crown. This year every sharp photo is a group shot.

A mutual friend remembers Jules asking everyone to step out of the booth for a moment. The player types “I thought you hated that picture. Was it the only one we got together?” Jules can now respond to what the player understood. The player could also have reached that conversation by asking Jules what made this particular picture worth keeping.

## Messages and AI friends

Messages opens first and remains the heart of the game. Players decide where to look, whom to believe, what to share and when to return to the main conversation.

### Type as yourself

- Start with the main chat focused. Type original messages, paste text, use emoji, send short bursts, or write several lines. **Enter** sends. **Shift + Enter** adds a line. Confirming a character in an input method leaves the draft unsent.
- Keep a separate draft and scroll position in every chat. Search old messages, jump to a date, quote an earlier line or preview a photo before sending. Switching apps never sends a draft.
- Accept slang, typos, jokes, indirect questions, wrong guesses and changes of subject. The friend can ask for clarification, change tone, deflect or volunteer a detail. There are no required phrases or reply buttons.
- Handle consecutive messages in order. A late answer belongs to the thread where it started. Notify the player without taking keyboard focus away from their current window.

### Call a friend

**Texts can be reread. Calls rely on memory.** Select the phone icon in any friend’s conversation to speak with them in real time. The friend answers aloud in character. Players can ask follow-up questions, interrupt gently, correct a misunderstanding or ask someone to repeat a name. While voice is available, players can reach an ending without typing a reply.

Before the first call, explain that the microphone sends speech to the AI service during the call. Give the player a chance to open Notes first.

> Calls aren’t saved. Want to remember something? Jot it down in Notes.

- **During a call**, show the friend’s name, microphone state, Mute, End call and Open Notes. Keep a compact call bar visible when the player switches apps or minimizes Messages. Let them browse photos and type notes without interrupting the call. Silence while taking notes carries no penalty.
- **After hanging up**, leave the text thread as it was. The game keeps no audio, transcript, saved captions, generated summary or automatic clue entry. Notes contains only what the player wrote. Players can ask a friend about a detail again in a new conversation.
- **Keep the relationship consistent.** A promise still matters after the call. Keep only the story consequences needed for continuity, such as whether the player agreed to take down a post. Other friends learn nothing from a private call unless someone tells them.
- **Distinguish a hang-up from a loss.** Ending a call normally, declining a call or losing the connection leaves the chat available. Closing Messages ends the active call and releases the microphone. If the upset friend deliberately cuts off contact, make that decision clear in their own words.
- **Keep text fully playable.** If the player declines microphone access or prefers typing, every situation remains solvable through text. Optional live captions disappear at hang-up and have no scrollback.

Before enabling calls, verify that the AI service’s audio and transcript handling meets the no-recording requirement. Exclude call content from game saves, diagnostics and analytics.

### Give each friend a point of view

For each contact, establish how they normally text, what they witnessed, what they heard secondhand and what they would keep private. Let the player see ordinary older exchanges so a small change in behaviour is meaningful.

| Contact in the photo-booth story | What they can tell the player                             | Where their knowledge ends                          |
| -------------------------------- | --------------------------------------------------------- | --------------------------------------------------- |
| Jules, the upset friend          | Why the blurry photograph matters, when ready             | What other people have said privately to the player |
| Ren, who was at the pier         | Who stepped into the booth and who asked for another turn | What Jules intended to do with the print            |
| Bea, who saw the post            | Which picture went public and who commented               | What happened off camera                            |

A friend can be honestly mistaken. A public post, a forwarded photo or something the player explicitly tells them can change what they know. They cannot see open folders, private conversations with other friends, unsent drafts or Notes. A rumour stays a rumour until the story supports it.

### Let the conversation breathe

- Respond to what the player means in context. “I’ll fix it” can be reassuring after a missed credit or alarming if the friend fears public attention.
- Let players recover from a bad guess by listening, correcting themselves or respecting a boundary. An ambiguous line should invite clarification. Repeatedly ignoring a clear request to stop can make the friend leave.
- Recognize insight even when the player never opened the relevant file. A thoughtful question can work. A correct accusation can still hurt. Keep the friend’s trust private. Avoid a fixed apology sequence or a required number of clues.
- Only the central friend’s disclosure or departure ends the run. Closing a window, another friend going offline, a pause or a connection failure has no effect on the outcome.

## Social Battery

**A full game must be playable at zero energy with no Gemini requests.** Keep the battery in the desktop taskbar, separate from the friends’ status. Its value never changes a friend’s feelings or decides an ending. Players can choose local text at any time to save energy for later.

### Starting values for playtesting

| Activity                                                                  | Energy spent                                                                 |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Generate a fresh scenario through Gemini                                  | 10 once the game opens                                                       |
| Receive an AI text reply from any friend                                  | 5 per reply, even if the player sent several short messages together         |
| Talk on a live call                                                       | 1 per 5 seconds of speech from either side, counting overlapping speech once |
| Browse files, inspect photos, read old chats, use Notes or pause to think | Free                                                                         |
| Start a prepared scenario, save, continue a game or use local text        | Free                                                                         |

Each new player starts with **100 energy** shared across all friends and stories. Show the cost before starting a new game or sending a message. At **20 energy**, the player can afford up to four live replies or about one minute and forty seconds of speech, subject to service availability. During calls, show remaining speech time. Pause the audio stream during long silences and offer a visible Resume button.

### How energy returns

**The battery recharges as Gemini tokens become available again.** There is no fixed refill timer. The taskbar shows personal energy and whether live chat is available. When live replies pause, show an estimated return time if the server can predict when the next reply will fit all limits. Otherwise say “Live replies unavailable” and keep local play available.

Gemini reports [token usage for each interaction](https://ai.google.dev/gemini-api/docs/tokens). An AI Studio key [cannot read the exact remaining project quota](https://discuss.ai.google.dev/t/official-way-to-check-own-usage-limits-gemini-subscription-ai-studio-api-key-for-a-read-only-widget/206986). Use a conservative server estimate for each model. Allow for other uses of the project and keep a safety margin.

1. **Estimate tokens left.** For each applicable token limit, subtract usage in its current window and outstanding reservations from the safe allowance. Track the player’s share and the shared project separately. Use input tokens for input limits and account for output and other billable usage in the spending budget.
2. **Calculate the refill ceiling.** Take the lowest percentage remaining across those token budgets, rounded down to a whole point from 0 to 100. A drop in shared capacity can pause refills. It never takes away energy the player already has.
3. **Return spent points once.** When the server stops counting a batch, call segment or scenario against its model’s per-minute token budget, its spent points become eligible for return. Restore as many as fit under the ceiling. Keep the rest pending until capacity recovers. Recalculate as usage changes and when the player returns, including time away. Checking the battery never sends a Gemini request.

For example, a player at zero has 40 points eligible to return. Their personal token budget has 60% left and the project has 25% left. The battery rises to **25**. If project capacity recovers to 50% with no other changes, the remaining 15 points bring the battery to **40**. Checking twice gives the same result.

### When live AI is unavailable

**Switch to local text automatically** if the next reply costs more than the available balance, the AI service is unavailable or a usage limit is reached. Keep the same conversation, relationships, pictures, notes and drafts. Finish any paid reply already in progress once. Handle subsequent messages locally without asking the player to resend them. Warn before the end of a call, release the microphone and continue in Messages. Calls stay unrecorded.

> Live replies are paused. Keep chatting locally or save your place and come back later.
>
> **Keep playing** · **Save & Quit**

Each friend can answer from a smaller set of written reactions using the same facts and relationship state. Keep free typing. If the local game cannot interpret a message, the friend asks for clarification without penalizing the player. Both endings remain reachable. Files, Loop, Notes and earlier messages work as usual. There is no wait for a refill. Let the player opt back into live replies when available. Never send a backlog of local messages or reconstruct a call.

### Five rules for AI usage

Google applies [Gemini rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) across the project. Depending on the model and tier, request frequency, input tokens and daily requests can each constrain play. A full player battery cannot guarantee available capacity.

1. **Message batching.** Display each sent message immediately. Collect consecutive short messages to the same friend for one reply. Start by waiting one second after the last message, with a four-second maximum from the first. Keep messages in order and conversations separate. A successful batch costs five energy once. Messages sent while a reply is in flight form the next batch.
2. **Prepared scenarios.** Bundle complete stories with their pictures, chat histories, supporting friends, social posts, local dialogue and both endings. Starting and finishing one locally requires no API calls. Rotate available stories before repeating. A newly generated scenario must also have a working local path before play begins.
3. **Server-side limits.** Check the project’s [active limits in AI Studio](https://aistudio.google.com/rate-limit). Enforce individual and shared caps on requests, tokens, voice sessions and daily usage, with a spending ceiling. Reserve capacity before starting work. If either budget is exhausted, stay local. Prioritize conversations already underway over generating new stories.
4. **Context optimization.** Send the current batch, the friend’s perspective, relevant facts and a short recent exchange. Include an older line only when it matters, such as a promise the player quotes. Cap input and reply length. Exclude private notes, unsent drafts, other chats, undiscovered clues and call content. Keep typing indicators, browsing and idle activity local.
5. **Persistent energy.** Store each player’s balance, pending returns, usage windows and reservations on the server. Use server time and apply spending and refills atomically across all windows. Refreshing, restarting the game or server, loading an old save, replaying and starting a new story all preserve the current balance. If capacity cannot be verified, keep the balance, pause refills and continue locally.

Charge once per delivered result or actual speech. Release unused reservations on failure. If a local answer has already resolved the turn, ignore any late AI answer. Count provider usage separately even when delivery fails. Store usage totals without recording conversations. If Gemini returns a rate-limit error, pause the affected service, respect the retry delay and keep the player’s remaining energy intact. A refill alone cannot clear a project limit.

Use [the zero-energy playtest](docs/scenarios.md#play-a-full-story-at-zero) to check all five rules.

## Save and continue

**A player can save at zero energy, close the browser and continue on another device.** Store signed-in players’ progress in the Supabase database `larpathon`. Saving, syncing and loading cost no energy and make no Gemini requests. Time away never advances the story or hurts a friendship.

### Saving a story

- **Sign in for cloud saves** from the title screen or the game menu using [Supabase Auth](https://supabase.com/docs/guides/auth). Explain that cloud saves include chats, unsent drafts and private Notes. Guests can play and save in the current browser. On sign-in, let them choose which guest stories to copy to their account.
- Offer **Save Game** and **Save & Quit** at any energy level. At zero, also offer **Save & Quit** beside **Keep playing**. Keep a manual save and a separate autosave for each playthrough. Autosave after each completed turn and when live play pauses. Starting another game preserves earlier saves.
- Show the friend’s name, save time and where the save is available. Show **Saved to cloud** only after Supabase confirms the write. Guests see **Saved on this device** after a successful local save.
- If the connection drops, keep a local copy marked **Saved on this device · Sync pending**. Let the player quit after explaining that another device will still see the last synced version. Retry when this browser reconnects under the same account. If neither save succeeds, keep the previous save and leave the game open with a retry option.

### Continuing on another device

Choose **Continue** after signing in with the same account. Show the latest save first and let the player choose any other manual save or autosave. Restore the same story and local dialogue, each friend’s knowledge and relationship, chats, drafts, unread messages, files, posts, Notes including unsaved edits, and open windows. Fit the windows to the current screen.

- Read the current Social Battery from the server across all devices. Carry guest usage forward on sign-in so importing a story never grants extra energy. Offer **Resume live chat** when the next reply fits both budgets and the service is available. Local play remains available at zero.
- Leave drafts unsent. If the player saved while waiting for a reply, recover the completed reply once if available. Otherwise let them finish the turn locally or wait for live chat. Loading never resends a message or applies a relationship change twice.
- Quitting ends a call and releases the microphone. Restore only story consequences, such as a promise the player made. Never reconnect a call or store audio, captions, transcripts or recaps. Keep private Notes and drafts out of Gemini requests.

### Protecting progress in larpathon

The planned `game_saves` table holds one row per account, playthrough and save type. Keep a versioned snapshot of the game, a revision number and a server timestamp. Exclude energy, usage counters and credentials from every snapshot.

Use [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security) so players can only list, read, create, update or delete their own saves. Check the owner against the signed-in account and prevent changes of ownership. Keep cached saves and pending uploads separate by account. Signing out hides them immediately.

When updating a save, check its revision and write the new version in one database operation. If two devices changed the same save, keep the cloud version and save the other as a separate playthrough. Show both save times and let the player choose which conversation to continue.

Try [saving mid-conversation](docs/scenarios.md#save-and-come-back) and [switching devices](docs/scenarios.md#continue-on-another-device) before and after capacity returns.

## A fresh situation every New Game

Build one coherent history for the desktop before the first message. Use Gemini when available or assemble a fresh situation locally from compatible, prepared story elements. Give the player several plausible ways to uncover it. Every photo-based lead must match something visible in the actual image. If the story depends on a date, a face or a reflection that the image lacks, change the lead or the picture before play begins.

1. **Choose the relationship and ordinary routine.** Two childhood friends take a picture every summer. Two bandmates always listen to the first mix together. Establish that rhythm in old chats and files.
2. **Choose what changed.** Vary the incident, who was involved, what the upset friend thinks happened, and what they need now. Sometimes the player made a mistake. Sometimes nobody did.
3. **Give each person a view of the event.** Decide who was present, what was public, who misunderstood something and why the friend is reluctant to explain.
4. **Populate the desktop.** Make photos, file dates, conversations, comments and captions agree with the event. Include everyday pictures and unrelated chatter. Any apparent contradiction should have a discoverable explanation.
5. **Check variety and fairness.** Each new run must change a meaningful part of the situation and the conversation it calls for. Avoid recently used combinations. Swapping names or colours alone does not count. Check that there are multiple leads, including a way forward through conversation alone.

Keep the underlying events stable throughout the run. Friends can revise what they believe as they learn more. **Continue** should preserve the same situation, contacts, files and conversations. **New Game** creates a fresh world. Offer **Replay this situation** separately for players who want to try different words.

## Explore the desktop

### Files and Photos

- Browse a folder tree with Pictures, Downloads, Screenshots and shared albums. Support back, forward, up, recent files, search, list and thumbnail views, sorting and file properties.
- Open multiple folders and pictures independently. Zoom, pan, rotate, browse adjacent frames and compare a posted crop with the original. Distinguish the time a picture was taken from the time someone uploaded it.
- Let details carry the story. A reflection shows who stayed behind. A contact sheet shows who kept a seat empty. A screenshot preserves the caption someone edited. Provide equivalent text descriptions of visible details without revealing conclusions.
- Support ordinary file actions within the fictional desktop, including selecting, copying, moving, renaming, deleting and restoring from the recycle bin. Dragging a picture into Messages creates an attachment preview the player can cancel.
- Players can discuss anything they notice. Reading a file never announces a discovery to the cast. Important information should remain recoverable if a file is moved or deleted.

### Loop

Browse profiles, posts, comments, tags and shared pictures. Compare a public version of an event with the private conversation around it. Dates, audience settings and edits can matter as much as the image. Friends only learn about actions visible to them.

### Notes

Open a blank plain-text document with a cursor. Type anything, select, cut, copy, paste, undo, redo, find, replace and toggle word wrap. Create, open, save and rename text files in the fictional file system. Ask whether to save, discard or cancel when closing an unsaved document.

Notes is private and optional. It never fills itself in, labels a clue, judges a theory or unlocks a reply. Opening Notes during a call returns to the current document and cursor position. Friends only learn what the player deliberately tells them. Leaving Notes blank throughout a game is a valid way to play.

### Window behaviour

| Operation                | Expected behaviour                                                                                                                                                                                                                  |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Launch and switch        | Open apps from desktop icons, an app menu or pinned taskbar shortcuts. Click a window to bring it forward or switch through taskbar previews. Only the focused window receives typing and editing commands.                         |
| Arrange                  | Drag title bars, resize from edges or corners, overlap windows, snap left or right, tile windows in quarters and adjust the divider between snapped windows. Any two apps can sit together.                                         |
| Manage                   | Minimize to the taskbar, maximize, restore the last size and position, close, reopen and show the desktop. Double-click a title bar to toggle maximize. Offer a right-click window menu and keyboard access to the same operations. |
| Work across displays     | Keep a chat on one screen and photos on another. Where supported, let the player pop an app into a separate window and move it to another monitor. Both views share one game. Bring windows back if a display disappears.           |
| Stay in the conversation | Closing Messages removes its window. Replies collect as unread messages. Reopening restores threads and drafts. Closing a second window leaves the game running.                                                                    |
| Use a small screen       | Provide a full-window app switcher, touch-friendly controls and side-by-side views when space permits. Preserve the same information and choices.                                                                                   |

All apps, contacts and files belong to the fictional desktop. The game needs no access to real photos, files or social accounts. Request microphone access only when the player starts a call. Stop sending audio while muted and release the microphone when the call ends or disconnects.

## What to test before calling the design ready

- [ ] Start two games in a row. Identify a meaningful change in the problem, evidence and useful conversation. Continue one and confirm its history stays consistent.
- [ ] Approach the same situation through pictures, a supporting friend, or a direct talk with the upset friend. All three approaches should be viable.
- [ ] Call a supporting friend, make a private note, then call the upset friend. Reach a win without typing a chat message. Verify that neither friend can read Notes.
- [ ] After a call, reopen Messages and resume the game. Check that a promise still matters and the player can review their own notes. Verify that the game saved no call audio, transcript or recap in history, logs or saves.
- [ ] Test muting, hanging up, a dropped call and denied microphone access. Confirm that the microphone stops transmitting, text still works and no accidental loss occurs.
- [ ] Ask two contacts about the same event. Each knows only their part. Put a made-up fact in Notes and confirm nobody reacts to it.
- [ ] Type while another friend replies. Switch windows, close Messages, reopen it and check the active draft, unread messages and focus.
- [ ] Arrange Files and Photos together, move Messages to a second display if available, then restore everything on one screen without losing progress.
- [ ] Reach a win without collecting clues or using Notes. Recover from one misunderstanding. In a separate run, cross a stated boundary and see the friend leave.
- [ ] Simulate a failed AI reply. Answer the sent message locally once, preserve any newer draft and leave the player’s energy intact.
- [ ] Reach zero during a call. Verify the microphone closes, the relationship stays intact and the player can finish by typing. Start a fresh local game with zero energy.
- [ ] Simulate a shared quota limit at full battery. Keep the balance intact, avoid retry loops and finish the same story locally. Restore live replies without duplicate messages.
- [ ] Open two windows, send quick messages, reload and replay. Check that both windows share one balance and each successful AI interaction is charged only once.
- [ ] Vary the remaining personal and project tokens independently. Verify partial recharges, time away, delayed returns and no duplicate refills after reloading.
- [ ] Save at zero and close the browser. Continue before and after live replies return. Verify the same story, private notes, draft, open photo and current energy. Simulate a failed save and recover the previous one.
- [ ] Save to `larpathon` and continue in a fresh browser with the same account. Verify the manual save and autosave independently with Gemini unavailable.
- [ ] Try to read or change another player’s save while signed out and from a second account. Check database access, cached copies and pending uploads.
- [ ] Edit the same save on two devices while one is offline. Reconnect and recover either version without overwriting the other.

Additional possibilities are collected in [IDEAS.md](IDEAS.md).
