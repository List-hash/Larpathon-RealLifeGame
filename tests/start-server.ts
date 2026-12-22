import type { FullConfig } from "@playwright/test";
import { createServer } from "vite";

// Keep tests independent of the developer's server, accounts and saved battery.
// Owning the server here also lets Windows close SQLite and HTTP in order.
export default async function startServer(config: FullConfig) {
  const url = new URL(
    config.projects[0]?.use.baseURL ?? "http://127.0.0.1:4173",
  );
  Object.assign(process.env, {
    GAME_DB: ":memory:",
    SUPABASE_URL: "",
    SUPABASE_ANON_KEY: "",
  });
  const server = await createServer({
    mode: "test",
    envDir: false,
    server: {
      host: url.hostname,
      port: Number(url.port),
      strictPort: true,
      hmr: false,
      watch: null,
    },
  });
  await server.listen();
  return async () => {
    await server.close();
  };
}
