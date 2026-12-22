# Working on It's Fine

Read [PRD.md](PRD.md) for the design draft and [README.md](README.md) for the current prototype. The owner is finalizing features. Keep this phase to design and documentation until the owner asks to start implementation.

## Git workflow

The owner wants changes committed and pushed directly to `main` after each completed change.

1. Check `git status --short --branch` and the configured remote before editing. Work on `main`. If the working tree is clean, sync with `git pull --ff-only origin main`.
2. Keep unrelated local work intact. Stage only the files or hunks that belong to the task. Review the staged diff and run `git diff --cached --check`.
3. Run the relevant checks below. Fix failures caused by the change before committing.
4. Commit with a short description of what changed, then run `git push origin main`. Skip empty commits and pull requests.
5. Verify that the remote `main` points to the pushed commit and report the commit ID and checks. If the branches diverge, preserve both sets of work. Never force-push or discard someone else's changes.

## Development

- Use npm and keep `package-lock.json` in sync with `package.json`. Keep credentials, local settings, test output, and build artifacts out of Git.
- The client uses Vite, strict TypeScript, Preact, HTML, and CSS. Prefer native browser controls for accessible dialogs and buttons.
- The prototype keeps story data in `src/stories.ts` and outcome rules in `src/game.ts`. Test both endings and replay when implementation resumes. The prototype’s preset replies and automatic clue collection are specific to that build.
- Keep Gemini calls in `server/`. Never copy the API key into client code, a `VITE_` variable, logs, fixtures or the tracked `.env.example`. Keep tests independent of live credentials.
- Preserve the core rule. The friend opening up is a win. The friend leaving the chat is a loss. Viewing history should never advance the conversation.
- Update the README when setup or shipped features change. Keep product decisions in the PRD and optional experiments in `IDEAS.md`.

## Checks

- Run `npm run check` for formatting, lint, type checking, and a production build.
- Run `npm test` for browser-facing changes. Check keyboard interaction and narrow screens when changing the interface.
- For documentation-only changes, check local links and the staged diff.
