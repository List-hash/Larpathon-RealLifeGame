# It's Fine

Mira keeps saying “it’s fine.” Type to her, ask Pippin, June or Sol what they saw, or explore a fictional ’90s desktop. You win when Mira opens up and lose if she leaves the conversation.

This playable build has four prepared nights. All four work locally, including free typing and both endings. You can also try story variations, Social Battery, voice calls on supported browsers and optional [cloud saves](docs/cloud.md).

[Watch the 90-second gameplay demo](docs/its-fine-demo.mp4). It shows the winning ending of “One more frame.”

![Mira’s chat beside a Loop post from The Lantern on the game's pixel-art desktop](docs/desktop.png)

## Run locally

Use Node.js 24 and npm. Run `npm ci` from the repository root once after cloning. Start the game from the same folder.

```sh
npm run dev
```

Open the local URL printed in the terminal and select **Start game**. Try typing “What happened?” and press Enter. You can play without an account, an API key or a `.env` file.

Leave the server terminal open. Running `npm run dev` again prints the existing game URL. To restart, press Ctrl+C in the original terminal and run the command again. On Node.js 24, a SQLite experimental warning can appear during startup. You can play once the local URL appears.

## Play

- **Start game** opens a fresh night. It tries the unplayed stories first. Choose a particular story from **Night** or use **Replay** after an ending.
- In **Messages**, type to Mira, Pippin, June or Sol. Enter sends, Shift + Enter adds a line. Quick messages to one friend get a single reply. Each friend has a separate draft and unread count. **Earlier** is read-only. **Tonight** returns to the conversation.
- In local mode the game recognizes a limited set of topics and intentions. Try asking what happened, then respond to what Mira tells you. A question or apology about a specific detail can help. You can finish through conversation alone.
- On **Loop**, expand the featured comment, explore a tag or open a friend’s profile to message them. Bookmark posts to find them again under **Saved** in this playthrough.
- In **Files**, read the text file or open the picture. Zoom in and drag to pan. Try **Night → One more frame** and compare the group pictures on Loop with the original photo strip in Files. Nothing you view is automatically announced to friends.
- **Notes** starts blank. Type freely, toggle word wrap or press Ctrl + F (Command + F on Mac) to find and replace text. Your notes stay in that playthrough.

### Desktop controls

- Use the shortcuts, **Start** menu or taskbar to open apps. Closing Messages keeps the conversation going. A reply can arrive while you’re in another app.
- On a wide screen, drag a title bar or resize from an edge or corner. Double-click the title bar to maximize or restore. Right-click the bar or select its icon to snap windows into halves or quarters when space allows. Drag a shared edge to adjust the split.
- With the title icon focused, use the arrow keys to move a window or Shift + arrows to resize it. Narrow screens show one app at a time. Use the taskbar to switch.
- **Start → Settings** changes the wallpaper, sound and optional live replies. On the title screen, the app shortcuts open the latest save or start the first night.

### Save and resume

Every playthrough autosaves in this browser, including unsent drafts, unread replies, notes, open files and window positions. **Start → Save Game** writes a separate manual checkpoint. **Save & Quit** writes a checkpoint and returns to the title.

Choose **Continue** to load or delete a save. Loading a manual checkpoint starts a separate copy, so the old autosave remains available. Loading an interrupted turn resolves it locally once. If saving fails, the game stays open for a retry.

Saves use local storage for the current browser profile and site address. People who share that profile can open the saves. Clearing site data removes them. Keep the same host and port when returning.

## Gemini and Social Battery

The development and preview servers run the game API at `/api/play`. For Gemini messaging, copy [.env.example](.env.example) to `.env` if needed. Set `GEMINI_API_KEY` to your [Google AI Studio key](https://aistudio.google.com/api-keys) and restart the server. The default `GEMINI_MODEL` is `gemini-3.1-flash-lite`. Keep the key on the server and keep the development server private.

With a key configured, **Gemini · 5 energy per reply** appears below the message box by default. Gemini receives the sent text, the selected friend’s fictional background, relevant story information, and up to five recent Gemini exchanges in that conversation. A photo attachment sends its written description. Notes, drafts, calls and other conversations stay out of requests. Provider charges may apply.

- A burst of messages to one friend costs **5 energy** when a live reply arrives. Watch the taskbar drop from 100 to 95. Energy returns as usage leaves the server’s rolling capacity window. The balance is shared across friends, browser tabs and nights.
- For free chat, open **Social Battery** and turn off **Use live replies for all friends**. The browser remembers that choice. Without a key the game starts in free chat, with the option to try metered replies from the built-in story engine.
- If Gemini is busy, the server can retry once within the original time limit. A failed turn gets one free local reply. **Messages** shows why live replies paused and when you can try again, if known. Select **Resume Gemini** below the message box to use it for new messages. The game never resends free chat.
- **New variation** costs 10 energy and uses a different written motivation for the selected incident.

For an optional backup model, set `GEMINI_FALLBACK_MODEL` in `.env` to a model your key can access, such as `gemini-3.5-flash-lite`, and restart the server. Check [Gemini pricing](https://aistudio.google.com/docs/pricing) before switching. On a temporary server error the retry uses the backup. After an overload or timeout, new live messages use the backup for one minute. Timeouts never resend the original message. Usage limits pause live chat across both models. Leave the setting empty to use only `GEMINI_MODEL`.

## Calls and cloud saves

- In **Messages**, select the phone button and allow microphone access. Calls use the browser’s on-device English recognition, local voice and the game’s written dialogue. Gemini is used for messaging only. If prompted, install the English speech pack first.
- Try “Can you hear me?” and wait for **Mic on** before speaking again. Use **Live captions** to check what the browser heard. **Interrupt** cuts a reply short and reopens the microphone. **Resume** restarts listening after a long pause.
- Five seconds of speech uses 1 energy. The game saves relationship changes without audio or transcripts. If local speech is unavailable, keep playing by text.
- To test saving across devices, follow the [Supabase setup guide](docs/cloud.md). Guest saves work without setup.

## Verify changes

Install the Chromium headless shell once for the browser tests, then run the checks.

```sh
npx playwright install chromium --only-shell
npm run check
npm test
```

| Command           | Purpose                                                  |
| ----------------- | -------------------------------------------------------- |
| `npm run dev`     | Start the development server with live updates           |
| `npm run format`  | Format source files with Biome                           |
| `npm run lint`    | Check formatting and lint rules                          |
| `npm run build`   | Type-check the project and build static files in `dist/` |
| `npm run check`   | Run lint and build together                              |
| `npm test`        | Run browser, story and server tests without credentials  |
| `npm run preview` | Serve the production build locally after building        |

## Project layout

- [PRD.md](PRD.md) describes the next version’s game loop, desktop features and playtest goals.
- [The last strip](docs/scenarios.md) is a paper playtest with three hidden explanations and six additional story prompts.
- [IDEAS.md](IDEAS.md) collects 48 possible features and future stories.
- [agents.MD](agents.MD) records the development workflow, including direct commits and pushes to `main`.
- [src/stories.ts](src/stories.ts) holds the nights, conversation topics and dialogue. [src/game.ts](src/game.ts) determines replies and endings.
- [src/desktop.tsx](src/desktop.tsx), [src/chat.tsx](src/chat.tsx) and [src/apps.tsx](src/apps.tsx) render the game.
- [src/windows.tsx](src/windows.tsx) manages the workspace and [src/saves.ts](src/saves.ts) validates and stores local checkpoints.
- [public/art/](public/art/) holds the app icons, pictures and character portraits. See the [artwork notes](docs/artwork.md) for the original image prompts.
- [server/](server/) contains the local story API and Social Battery logic. [tests/](tests/) contains the automated checks.

The title uses [Jersey 10](https://fonts.google.com/specimen/Jersey+10) bundled locally through Fontsource.
