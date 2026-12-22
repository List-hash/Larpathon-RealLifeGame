import type { Connect } from "vite";
import { createWriter, requestSchema } from "./gemini.ts";

// This is a local single-player endpoint. A public host needs its own access controls.
export function chatApi(
  env: Record<string, string>,
): Connect.NextHandleFunction {
  const key = env.GEMINI_API_KEY?.trim();
  const writer = key
    ? createWriter(key, env.GEMINI_MODEL?.trim() || "gemini-helium")
    : null;
  let recent: number[] = [];
  return async (req, res, next) => {
    if (req.url !== "/api/gemini") return next();
    function send(code: number, data: object = {}) {
      res.writeHead(code, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(data));
    }

    const local = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
      req.socket.remoteAddress ?? "",
    );
    if (req.method === "GET") return send(200, { enabled: local && !!writer });
    if (req.method !== "POST") return send(405);
    const { origin, host } = req.headers;
    if (!local || (origin !== `http://${host}` && origin !== `https://${host}`))
      return send(403);
    if (!writer) return send(503);
    if (req.headers["content-type"]?.split(";")[0] !== "application/json")
      return send(415);
    let body = "";
    try {
      req.setEncoding("utf8");
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 8192) return send(413);
      }
      const parsed = requestSchema.safeParse(JSON.parse(body));
      if (!parsed.success) return send(400);
      const now = Date.now();
      recent = recent.filter((time) => time > now - 60000);
      if (recent.length >= 20) return send(429);
      recent.push(now);
      try {
        return send(200, await writer(parsed.data));
      } catch {
        // Never forward provider errors or request details to the browser.
        return send(502);
      }
    } catch {
      return send(400);
    }
  };
}
