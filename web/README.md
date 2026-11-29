# Town Lens web app

Routes: `/` is the landing page, `/map` is the map app (also the installed app's start page); old `/mapa` links still open it.

```bash
npm install
cp .env.example .env.local   # add the Spur AI values (optional; the app works without them)
npm run dev                  # http://localhost:5173, AI route served at /api/ai/*
npm run build                # static site in dist/
npm run build:lambda         # AI route as an AWS Lambda in dist-lambda/index.mjs
```

## Deploying on AWS

1. **Site:** upload `dist/` to an S3 bucket behind CloudFront, or connect the repo to AWS Amplify Hosting
   (build command `cd web && npm ci && npm run build`, output `web/dist`). Serve `index.html` for unknown paths.
2. **AI route:** create a Lambda (Node 20, handler `index.handler`) from `dist-lambda/index.mjs`, set
   `SPUR_API_BASE`, `SPUR_API_KEY`, `SPUR_MODEL`, and add a Function URL.
   - Same domain (recommended): add a CloudFront behaviour for `/api/*` pointing at the Function URL.
   - Different domain: set `ALLOWED_ORIGIN` on the Lambda to the site's URL and build the site with
     `VITE_AI_BASE=https://<function-url-host>`.

### Protecting the AI route

The route has no login (residents don't sign in), so anyone who finds it can call it. The code limits what a call can do:
it accepts only the exact numbers the app sends (no free text besides a 500-character question), refuses bodies over
12 KB, rate-limits each client (10 a minute) and each instance (300 an hour), and never returns the provider's error text.
Answers that call the water safe, give a depth, or contain a link or phone number are withheld (`unsafeAnswer` in
`server/ai.ts`). On Vercel, other websites' pages are refused by their `Origin`; set `ALLOWED_ORIGINS`
(comma-separated) only if another site of yours must call it.

Those counters live in memory, so also set hard limits outside the code. On Vercel: a Firewall rate-limit rule on
`/api/ai/*` (Project > Firewall > Add rule, rate limit by IP), and keep the Gemini key on the free tier or put a budget
on its Google Cloud project. On AWS:

- **Reserved concurrency** on the Lambda (for example 2), so a flood of calls can't fan out.
- **A spending cap** on the Spur key.
- Behind CloudFront: set `TRUST_FORWARDED_FOR=1` so clients are told apart by IP, and optionally add an AWS WAF
  rate-based rule on `/api/*`. Don't set it when the Function URL is reached directly (the header could be forged).
- Tune the in-memory limits with `AI_RATE_PER_MINUTE` and `AI_RATE_PER_HOUR_GLOBAL`.

## Checks

```bash
npm run lint        # ESLint (typescript-eslint + react-hooks), zero warnings allowed
npm run typecheck   # tsc, strict
npm test            # Vitest: AI route validation and output guard, rate limiting, the Vercel and Lambda entries, share links
npm run check       # all three (what CI runs, plus the builds)
```

## Data

- `public/data/osm-*.geojson`: OpenStreetMap geometry for the refuge, lagoon, rivers, roads.
- `public/data/jrc-*`: JRC Global Surface Water baseline, written by `pipeline/run.py jrc`.
- `src/data/passes.json`: the real NISAR pass list. Each pass has `sample` values until
  `pipeline/run.py passes` adds a `measured` block, which the app then uses instead.
