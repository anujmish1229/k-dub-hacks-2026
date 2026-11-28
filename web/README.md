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

## Data

- `public/data/osm-*.geojson`: OpenStreetMap geometry for the refuge, lagoon, rivers, roads.
- `public/data/jrc-*`: JRC Global Surface Water baseline, written by `pipeline/run.py jrc`.
- `src/data/passes.json`: the real NISAR pass list. Each pass has `sample` values until
  `pipeline/run.py passes` adds a `measured` block, which the app then uses instead.
