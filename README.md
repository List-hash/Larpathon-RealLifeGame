# It's Fine

Your friend keeps saying “it’s fine.” Look back through old chats for clues, then choose what to say. You win when your friend opens up and lose if they leave the chat.

This single-player browser game is in its first setup phase. The starter includes a responsive title screen and a **How to play** guide. The conversation, clues, and endings are planned in the [product requirements](PRD.md).

## Run locally

Use Node.js 24 and npm. From the repository root, run

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. No API keys or backend services are required.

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
| `npm test`        | Run the Playwright browser tests with a local server     |
| `npm run preview` | Serve the production build locally after building        |

## Project layout

- [PRD.md](PRD.md) describes the game loop, scope, and acceptance checks.
- [agents.MD](agents.MD) records the development workflow, including direct commits and pushes to `main`.
- [index.html](index.html) and [src/](src/) contain the game shell, styles, and artwork.
- [tests/](tests/) contains browser tests.

The title uses [Jersey 10](https://fonts.google.com/specimen/Jersey+10) bundled locally through Fontsource.
