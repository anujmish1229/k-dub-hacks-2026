# Security

Please report a vulnerability privately through GitHub's "Report a vulnerability" (Security tab), not in a public
issue.

## What's in place

**The AI route** (`web/server/ai.ts`, served by `web/api/ai/[route].ts` on Vercel and `web/server/lambda.ts` on AWS)
- AI keys stay on the server; the browser and the iPhone app only send validated numbers and a question.
- Requests are validated field by field (the numbers are rebuilt, so no free text gets in besides a 500-character
  question), size-limited (12 KB) and rate-limited (10 a minute per client, 300 an hour per instance).
- Other websites can't call it from their visitors' browsers: a request whose `Origin` isn't the site's own (or one
  listed in `ALLOWED_ORIGINS`) is refused. Requests without an `Origin`, like the iPhone app's, are allowed.
- Clients are told apart by the address Vercel's edge saw (`x-real-ip`), which a client can't set.
- Answers are checked before they're returned. An answer that calls a place or the water safe, gives a depth, or
  contains a link, email or phone number is withheld: a question gets a plain refusal pointing to SINAC, and a
  summary fails so the page shows its own written one. The model is also told never to follow instructions inside a
  question. This matters because a crafted question can talk a model out of its rules.
- The provider's error text never reaches the browser.

**The site** (`web/vercel.json`)
- A Content-Security-Policy that allows scripts only from the site itself and data only from the map tile hosts,
  Nominatim, Open-Meteo and the page's own `data:`/`blob:` URLs (the map draws its cloud layer from one). No inline
  scripts and no `eval`. The site can't be framed.
- HSTS, `nosniff`, a strict referrer policy and a Permissions-Policy (camera off; microphone for voice questions only).
- Text from data (site and area names) is set as text, never as HTML.

**Locally**
- `pipeline/serve.py` (measuring a drawn area) listens on 127.0.0.1 only, refuses non-local `Host` headers (DNS
  rebinding), accepts only JSON POSTs up to 64 KB, and serves files only from inside each area's folder. Don't expose
  it to a network.
- `docker compose up` publishes the dev server on 127.0.0.1 only, because it spends your AI key.

**CI** (`.github/workflows/`)
- Workflows are read-only by default. Only the job that commits new data and opens issues can write.
- Values computed in a step reach the shell as environment variables, never pasted into the script.
- The Vercel CLI used for deploys is pinned to a version, because it runs with `VERCEL_TOKEN`.
- `npm audit` (production dependencies, high and above) runs on every push.

**People's data**
- Residents' places and notes are kept only on their own phone (the browser's storage, or the iPhone app's files with
  full data protection).
- Photo locations are read on the device. Photos are re-encoded before they're kept, which drops their metadata.

## What the code can't do on its own

The in-memory rate limits slow one client down. They aren't a ceiling: each server instance keeps its own counters,
and someone with many IP addresses can spread their calls. Set these in the services' dashboards:

- **Google AI Studio:** keep the key on the free tier, or set a budget alert and quota on the Google Cloud project if
  you move to a paid tier. When the free quota runs out, Ask Town Lens falls back to the residents' guide.
- **Vercel Firewall:** add a rate-limit rule on `/api/ai/*` (for example 20 requests a minute per IP). This is enforced
  at the edge, across all instances.
- **AWS (if you deploy the Lambda):** reserved concurrency, a spending cap, and `ALLOWED_ORIGIN` (see `web/README.md`).

## Updating the Content-Security-Policy

If the site starts loading from a new host (a tile server, an API), add that host to the right directive in
`web/vercel.json` (`img-src` for images and tiles, `connect-src` for `fetch`). Otherwise the browser blocks it and
the console shows "violates the following Content Security Policy directive".
