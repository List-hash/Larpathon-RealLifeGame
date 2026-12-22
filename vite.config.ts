import { defineConfig, loadEnv } from "vite";
import { chatApi } from "./server/api.ts";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "GEMINI_");
  return {
    plugins: [
      {
        name: "its-fine-local-chat",
        configureServer(server) {
          server.middlewares.use(chatApi(env));
        },
        configurePreviewServer(server) {
          server.middlewares.use(chatApi(env));
        },
      },
    ],
  };
});
