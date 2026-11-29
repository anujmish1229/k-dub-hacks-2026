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

/** Serves /api/ops/* (the field office) in dev from server/ops/handle.ts, with a local Postgres in web/.ops-db. */
function opsApi(): Plugin {
  return {
    name: "town-lens-ops-api",
    configureServer(server) {
      server.middlewares.use("/api/ops", async (req, res) => {
        const { handleOps, MAX_OPS_BODY } = await server.ssrLoadModule("/server/ops/handle.ts");
        const send = (status: number, json: unknown, cookie?: string) => {
          res.statusCode = status;
          res.setHeader("Content-Type", "application/json");
          res.setHeader("Cache-Control", "no-store");
          if (cookie) res.setHeader("Set-Cookie", cookie);
          res.end(JSON.stringify(json));
        };
        let body: unknown = null;
        if (req.method === "POST") {
          if (!(req.headers["content-type"] ?? "").includes("application/json")) return send(415, { error: "json only" });
          let raw = "";
          for await (const chunk of req) {
            raw += chunk;
            if (Buffer.byteLength(raw, "utf8") > MAX_OPS_BODY) {
              res.setHeader("Connection", "close");
              res.on("finish", () => req.destroy());
              return send(413, { error: "body too large" });
            }
          }
          try {
            body = JSON.parse(raw || "null");
          } catch {
            return send(400, { error: "invalid JSON" });
          }
        }
        const url = new URL(req.originalUrl ?? req.url ?? "/", "http://localhost");
        const out = await handleOps(req.method ?? "GET", url.pathname, url.searchParams, body, req.headers.cookie ?? null, req.socket.remoteAddress ?? "local", false);
        send(out.status, out.json, out.cookie);
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // make the AI keys from .env.local visible to the dev middleware (never exposed to the client: no VITE_ prefix)
  Object.assign(process.env, loadEnv(mode, process.cwd(), ["GEMINI_", "AI_", "SPUR_", "DATABASE_URL", "POSTGRES_URL", "OPS_"]));
  // "Measure with NISAR": areas drawn anywhere are processed by the pipeline's own server (pipeline/serve.py)
  const measure = "http://127.0.0.1:8787";
  return {
    plugins: [react(), tailwindcss(), aiApi(), opsApi()],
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
