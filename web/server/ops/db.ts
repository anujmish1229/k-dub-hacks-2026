// The field office's database: Postgres.
//
// - DATABASE_URL (or POSTGRES_URL) set: a real Postgres server. `docker compose up` runs one next to the site, so a
//   refuge office can keep residents' reports, home locations and lab results on its own machine.
// - not set: PGlite, the same Postgres compiled to WebAssembly, inside this process. `npm run dev` keeps it in
//   web/.ops-db; a serverless deployment without a database keeps it in memory, seeded fresh on each cold start
//   (fine for a demo, which only holds invented people).
// The tables are created and the demo data seeded on first use, so there is nothing to set up by hand.
import { fileURLToPath } from "node:url";
import { SCHEMA } from "./schema.js";
import { seed } from "./seed.js";

export type Db = {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
  exec(text: string): Promise<void>;
  kind: "postgres" | "pglite";
};

let opening: Promise<Db> | null = null;
export const db = () => (opening ??= open().catch((e) => ((opening = null), Promise.reject(e))));

async function open(): Promise<Db> {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  let d: Db;
  if (url) {
    const { default: postgres } = await import("postgres");
    // one connection per serverless instance; no prepared statements, so poolers (Neon, PgBouncer) are fine
    const sql = postgres(url, { max: 1, idle_timeout: 20, prepare: false, onnotice: () => {} });
    d = {
      kind: "postgres",
      query: async <T,>(text: string, params: unknown[] = []) => (await sql.unsafe(text, params as never[])) as unknown as T[],
      exec: async (text) => void (await sql.unsafe(text)),
    };
  } else {
    const { PGlite } = await import("@electric-sql/pglite");
    // web/.ops-db, wherever the dev server was started from
    const local = () => fileURLToPath(new URL("../../.ops-db", import.meta.url));
    const dir = process.env.OPS_PGLITE_DIR || (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME ? "memory://" : local());
    const pg = new PGlite(dir);
    d = {
      kind: "pglite",
      query: async <T,>(text: string, params: unknown[] = []) => (await pg.query<T>(text, params)).rows,
      exec: async (text) => void (await pg.exec(text)),
    };
  }
  await d.exec(SCHEMA);
  const [{ n }] = await d.query<{ n: number }>("select count(*)::int as n from users");
  if (!n) await seed(d);
  return d;
}

/** For tests: a fresh in-memory database each time. */
export function resetForTests() {
  opening = null;
}
