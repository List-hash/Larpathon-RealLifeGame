import { globSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

// Vite records the chosen port, which may differ from 5173. Treat locks as
// hints only and leave stale lock cleanup and startup to the Vite CLI.
async function runningGame() {
  for (const file of globSync("node_modules/.vite/lock/*.json")) {
    try {
      const lock = JSON.parse(readFileSync(file, "utf8"));
      if (
        lock.command !== "dev" ||
        lock.mode !== "development" ||
        resolve(lock.root) !== process.cwd()
      )
        continue;
      const url = new URL(lock.urls.local[0]);
      if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) continue;
      const response = await fetch(url, {
        redirect: "error",
        signal: AbortSignal.timeout(1200),
      });
      if (!response.ok) continue;
      const html = await response.text();
      if (
        html.includes("/@vite/client") &&
        html.includes("<title>It's Fine</title>")
      )
        return url.href;
    } catch {
      // The server may have exited or restarted while we checked it.
    }
  }
}

const existing = process.argv.length === 2 && (await runningGame());
if (existing) {
  console.log(`It's Fine is already running. Open ${existing}`);
} else {
  await import(
    new URL("./bin/vite.js", import.meta.resolve("vite/package.json"))
  );
}
