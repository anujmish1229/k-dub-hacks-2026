import { defineConfig, loadEnv, type Plugin } from "vite";
import { existsSync } from "node:fs";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/** Serves /api/ai/* in dev from server/ai.ts, so the Spur key stays server-side. */
function aiApi(): Plugin {
  return {
    name: "town-lens-ai-api",
    configureServer(server) {
      server.middlewares.use("/api/ai", async (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          return res.end();
        }
        const { handle, MAX_BODY_BYTES } = await server.ssrLoadModule("/server/ai.ts");
        const send = (status: number, json: unknown) => {
          res.statusCode = status;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify(json));
        };
        let raw = "";
        for await (const chunk of req) {
          raw += chunk;
          if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) {
            // answer first, then drop the rest of the upload
            res.setHeader("Connection", "close");
            res.on("finish", () => req.destroy());
            return send(413, { error: "body too large" });
          }
        }
        let body: unknown = null;
        try {
          body = JSON.parse(raw || "null");
        } catch {
          return send(400, { error: "invalid JSON" });
        }
        const out = await handle(req.url ?? "", body, { clientId: req.socket.remoteAddress ?? "local" });
        send(out.status, out.json);
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // make the AI keys from .env.local visible to the dev middleware (never exposed to the client: no VITE_ prefix)
  Object.assign(process.env, loadEnv(mode, process.cwd(), ["GEMINI_", "AI_", "SPUR_"]));
  // "Measure with NISAR": areas drawn anywhere are processed by the pipeline's own server (pipeline/serve.py)
  const measure = "http://127.0.0.1:8787";
  return {
    plugins: [react(), tailwindcss(), aiApi()],
    server: {
      proxy: {
        "/api/measure": measure,
        "/api/areas": measure,
        // areas shipped with the site (public/data/sites/area-…) are served from public/, the rest by serve.py
        "^/data/sites/area-": { target: measure, bypass: (req) => (existsSync(`public${(req.url ?? "").split("?")[0]}`) ? req.url : undefined) },
      },
    },
  };
});
