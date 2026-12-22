# It's Fine

Mira keeps saying “it’s fine.” Type to her, ask Pippin what they saw, or explore a fictional ’90s desktop. You win when Mira opens up and lose if she leaves the conversation.

This playable build has three prepared nights. All three work locally, including free typing and both endings. The [design draft](PRD.md) also covers future work such as voice calls, generated situations, Social Battery and cloud saves.

![Mira’s chat beside a Loop post from The Lantern on the game's pixel-art desktop](docs/desktop.png)

## Run locally

Use Node.js 24 and npm. Run these commands from the repository root.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite and select **Start game**. All three nights work with the key left blank.

## Play

- **Start game** opens a fresh night. It tries the unplayed stories first. Choose a particular story from **Night** or use **Replay** after an ending.
- In **Messages**, type to Mira or Pippin. Enter sends, Shift + Enter adds a line. Quick messages to one friend get a single reply. Each friend has a separate draft and unread count. **Earlier** is read-only. **Tonight** returns to the conversation.
- In local mode the game recognizes a limited set of topics and intentions. Try asking what happened, then respond to what Mira tells you. A question or apology about a specific detail can help. You can finish through conversation alone.
- On **Loop**, expand the comment. In **Files**, read the text file or open the picture. Zoom in and drag to pan. Nothing you view is automatically announced to friends.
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

## Enable Gemini

1. Get a key from [Google AI Studio](https://aistudio.google.com/api-keys). See [Google’s API key guide](https://ai.google.dev/gemini-api/docs/api-key) for setup.
2. Open the local `.env` in the repository root. For a new clone, copy [.env.example](.env.example) to `.env` first. Put your key after `GEMINI_API_KEY=`. Keep the file private and leave the variable name without a `VITE_` prefix.
3. Restart `npm run dev`. Open **Start → Settings** and check **Use Gemini for Mira’s replies**. The setting appears if the local server has a key. Each page load starts in local mode. Pippin always responds locally.

The default model is [Gemini Helium](https://ai.google.dev/gemini-api/docs/models/gemini-helium). To use a different compatible model, set `GEMINI_MODEL` and restart. The integration uses the Google GenAI SDK, [structured outputs](https://ai.google.dev/gemini-api/docs/structured-output) and [stateless interactions](https://ai.google.dev/gemini-api/docs/interactions-overview) with `store: false`.

When you opt in, sending a batch to Mira can incur a charge. The server sends the story opening, a hint, the current message, up to five consecutive recent live exchanges, relevant story facts and whether Mira has asked you to stop. Keep the conversation fictional. The game excludes unsent drafts, Notes, other chats and earlier local messages from the request.

If the service fails, Mira answers the sent messages locally and the game pauses live replies. Your new draft stays in the editor. To try live replies again, re-enable them in Settings. Automated tests use mock responses.

**Hosting.** The local `/api/gemini` endpoint runs with Vite dev and preview on the same machine. A static copy of `dist/` supports the written game only. For a public Gemini deployment, provide a separate authenticated server route with per-player limits and a usage budget. Keep the key on that server.

## Verify changes

Install the Chromium headless shell once for the browser tests, then run the checks.

```sh
npx playwright install chromium --only-shell
npm run check
npm test
```

| Command           | Purpose                                                    |
| ----------------- | ---------------------------------------------------------- |
| `npm run dev`     | Start the development server with live updates             |
| `npm run format`  | Format source files with Biome                             |
| `npm run lint`    | Check formatting and lint rules                            |
| `npm run build`   | Type-check the project and build static files in `dist/`   |
| `npm run check`   | Run lint and build together                                |
| `npm test`        | Run the browser, story and Gemini tests without a live key |
| `npm run preview` | Serve the production build locally after building          |

## Project layout

- [PRD.md](PRD.md) describes the next version’s game loop, desktop features and playtest goals.
- [The last strip](docs/scenarios.md) is a paper playtest with three hidden explanations and six additional story prompts.
- [IDEAS.md](IDEAS.md) collects 48 possible features and future stories.
- [agents.MD](agents.MD) records the development workflow, including direct commits and pushes to `main`.
- [src/stories.ts](src/stories.ts) holds the nights, conversation topics and dialogue. [src/game.ts](src/game.ts) determines replies and endings.
- [src/desktop.tsx](src/desktop.tsx), [src/chat.tsx](src/chat.tsx) and [src/apps.tsx](src/apps.tsx) render the game.
- [src/windows.tsx](src/windows.tsx) manages the workspace and [src/saves.ts](src/saves.ts) validates and stores local checkpoints.
- [public/art/](public/art/) holds the app icons, pictures and character portraits. See the [artwork notes](docs/artwork.md) for the original image prompts.
- [server/](server/) contains the local API and Gemini integration. [tests/](tests/) contains the automated checks.

The title uses [Jersey 10](https://fonts.google.com/specimen/Jersey+10) bundled locally through Fontsource.
