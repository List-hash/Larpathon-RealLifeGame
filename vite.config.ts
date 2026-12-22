import { defineConfig, loadEnv } from "vite";
import { playApi } from "./server/api.ts";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), [
    "GAME_",
    "SUPABASE_",
    ...(mode === "test" ? [] : ["GEMINI_"]),
  ]);
  return {
    server: {
      fs: {
        deny: [
          ".env",
          ".env.*",
          "*.{crt,pem}",
          "**/.git/**",
          "**/.its-fine/**",
        ],
      },
      watch: { ignored: ["**/.its-fine/**"] },
    },
    plugins: [
      {
        name: "its-fine-game",
        configureServer(server) {
          const api = playApi(env);
          server.middlewares.use(api.handler);
          server.httpServer?.once("close", api.close);
        },
        configurePreviewServer(server) {
          const api = playApi(env);
          server.middlewares.use(api.handler);
          server.httpServer.once("close", api.close);
        },
      },
    ],
  };
});
