# It's Fine

**Feature planning is in progress.** The [design draft](PRD.md) covers the next version. This README and screenshot describe the existing prototype.

## Current prototype

Mira keeps saying “it’s fine.” Explore a fictional desktop, look for clues and choose what to say. You win when she opens up and lose if she leaves the chat.

Play three independent nights with written dialogue or add Gemini for custom messages and dynamic responses. The game runs in the browser with Vite, Preact and TypeScript.

![Mira’s chat beside a Loop post from The Lantern on the game's pixel-art desktop](docs/desktop.png)

## Run locally

Use Node.js 24 and npm. Run these commands from the repository root.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite and select **Start game**. All three nights work with the key left blank.

## Play

- In **Messages**, select **Earlier** to read yesterday’s conversation. **Tonight** returns to the live chat.
- On **Loop**, expand the comment under the post. In **Files**, open the image and select a plus sign to inspect a detail.
- Choose **Save clue** to add a reply to Messages. **Notes** lets you pick which clue to bring up and shows connections between sources.
- Mention a clue, listen and take responsibility. You can browse without a time limit. Use the **Night** menu to switch stories or return to the title. The current run resets on refresh or restart.

## Enable Gemini

1. Get a key from [Google AI Studio](https://aistudio.google.com/api-keys). See [Google’s API key guide](https://ai.google.dev/gemini-api/docs/api-key) for setup.
2. Open the local `.env` in the repository root. For a new clone, copy [.env.example](.env.example) to `.env` first. Put your key after `GEMINI_API_KEY=`. Keep the file private and leave the variable name without a `VITE_` prefix.
3. Restart `npm run dev`. **Online · Gemini** and **Write your own** appear when the local server has a key. The first message checks whether the provider actually accepts it.

The default model is [Gemini Helium](https://ai.google.dev/gemini-api/docs/models/gemini-helium). To use a different compatible model, set `GEMINI_MODEL` and restart. The integration uses the Google GenAI SDK, [structured outputs](https://ai.google.dev/gemini-api/docs/structured-output) and [stateless interactions](https://ai.google.dev/gemini-api/docs/interactions-overview) with `store: false`.

**What leaves the game.** When enabled, both written and custom turns can make a paid Gemini request. The server sends the story opening, a hint, the latest message, up to five recent exchanges, prior pressure and discussed clue facts. Keep messages fictional. Unsent drafts, real files and the player’s own social accounts are never read by the server. Leave the key blank to use written dialogue only.

**If a call fails**, preset choices still work. A custom message stays in the editor for retry. Check the key, model and quota if this repeats. Automated tests use mock responses.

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
- [src/stories.ts](src/stories.ts) holds the nights, clues and dialogue. [src/game.ts](src/game.ts) determines replies and endings.
- [src/desktop.tsx](src/desktop.tsx), [src/chat.tsx](src/chat.tsx) and [src/apps.tsx](src/apps.tsx) render the game. [public/art/](public/art/) holds the pixel art.
- [server/](server/) contains the local API and Gemini integration. [tests/](tests/) contains the automated checks.

The title uses [Jersey 10](https://fonts.google.com/specimen/Jersey+10) bundled locally through Fontsource.
