# TownBoard: Build Plan for K-Dub Hacks 2026

*Based on `idea1-1.md` (the expanded version with Town Lens, the Network map and "Next town ahead").*
*Hacking starts **Fri Nov 27, 6:00 PM**. Submissions are due **Sun Nov 29, 4:00 PM**. Plan to submit by 2:00 PM.*

---

## Part 1: Do these tonight (no code)

MLH events almost always ban code written before kickoff. Tonight is for **accounts, keys, research, data checks and sketches only**. Don't scaffold the repo, don't write the Earth Engine script and don't write components. Read the Rules page first; if it says anything stricter, follow it.

### 1A. Accounts and API keys

Put every key in a password manager or a private note, **not in the repo**. You'll copy them into `.env.local` and Vercel tomorrow.

| # | Service | What to do | What you'll have | Time |
|---|---|---|---|---|
| 1 | **Google AI Studio** (aistudio.google.com) | Sign in and click "Get API key". Note the current **Flash** model name and the free-tier rate limits. | `GEMINI_API_KEY` | 5 min |
| 2 | **Google Earth Engine** (code.earthengine.google.com/register) | Register for **noncommercial / education** use. This creates or links a Google Cloud project. **Do this first: approval can take time.** Once approved, open the Code Editor once to check it loads. | Approved EE account + Cloud project ID | 10 min, then wait |
| 3 | **Copernicus Data Space** (dataspace.copernicus.eu) | Make a free account. This is the **backup** for Town Lens: the Copernicus Browser can export Sentinel-1/2 before/after images with no code. | Login | 5 min |
| 4 | **Firebase** (console.firebase.google.com) | Create project `townboard`. Stay on the free **Spark** plan. Then: (a) add a **Web app** and copy the config object; (b) enable **Firestore** in test mode; (c) go to Project settings → Cloud Messaging → Web Push certificates → **Generate key pair** (the VAPID key); (d) go to Project settings → Service accounts → **Generate new private key** (a JSON file; keep it secret). Optional: enable **Auth** with email/password for the admin login. | Web config, `VAPID_KEY`, service-account JSON | 15 min |
| 5 | **Vercel** (vercel.com) | Sign up with GitHub. Install the CLI: `npm i -g vercel`, then `vercel login`. | Deploy target | 5 min |
| 6 | **MapTiler** (maptiler.com, free tier) | Sign up and copy the API key. This gives nice vector basemaps for MapLibre. The fallback, which needs no key, is Carto basemaps. Don't hammer the raw tile.openstreetmap.org servers. | `NEXT_PUBLIC_MAPTILER_KEY` | 5 min |
| 7 | **GitHub** | This repo exists already. Add your teammates as collaborators now. | Team access | 2 min |
| 8 | **Devpost / MLH / Discord** | Register on the K-Dub Hacks Devpost, make sure your MLH profile is complete, and join the Discord. Create the Devpost project draft and add teammates. | Submission ready | 10 min |
| 9 | *(Optional)* **Twilio** | Trial account for an SMS fallback if push breaks. Trial accounts can only text **verified** numbers, so verify your team's phones tonight. | `TWILIO_*` keys | 10 min |
| 10 | *(Optional)* **Domain** | MLH sponsors often give a free domain (.tech, .xyz and so on). Grab the code at kickoff. A `*.vercel.app` URL works fine too. | — | — |
| 11 | *(Optional)* **Lovable** | Free account, only if you plan to build the "Customize in Lovable" button. | — | — |

**Tools to install tonight (installing tools isn't code):**
```bash
node -v            # want Node 20 or 22 LTS
npm i -g pnpm vercel firebase-tools
firebase login
```
Also check: what iOS version your iPhones run (web push needs **iOS 16.4+**, and only works once the site is **added to the Home Screen**), and that Chrome on Android is up to date.

### 1B. Pick the town: go with **Bracebridge**

Bracebridge beats Elora/St. Jacobs for this version of the idea because:
- It's on **Hwy 11**, so the "Next town ahead" chain works naturally: Orillia → Gravenhurst → **Bracebridge** → Huntsville → Burk's Falls → South River → North Bay (that's 7 towns for the Network map).
- It has a **real past flood** you can use for Town Lens: the **spring 2019 Muskoka River flooding** (Bracebridge declared a state of emergency in late April 2019). Check the dates tonight from news articles.
- It has a real wildfire story for the pitch.

**Check the OSM data tonight** at **overpass-turbo.eu**. This is a query in a web tool, not project code. Paste this and click Run:

```
[out:json][timeout:60];
area["name"="Bracebridge"]["boundary"="administrative"]->.a;
(
  nwr["amenity"~"^(toilets|cafe|restaurant|fast_food|fuel|hospital|clinic|pharmacy|parking|charging_station)$"](area.a);
  nwr["shop"](area.a);
);
out center;
```
Change the last line to `out count;` to just get the count. **You want 100 or more results, with at least a few toilets, cafes and fuel stations.** If Bracebridge is thin, try Huntsville or Gravenhurst as the "hero" town. Run the same check on the other Hwy 11 towns as well (they only need a little data each).

### 1C. Research to bookmark (check the data formats, don't write fetchers)

Open each of these, look at what the data looks like, and save the URLs in a shared note.

| Hazard | Source to check | Notes |
|---|---|---|
| Weather alerts | Environment Canada: the city RSS/Atom feed for Bracebridge on weather.gc.ca, plus the **MSC GeoMet API** (api.weather.gc.ca) weather-alerts collection | **This is your most likely *real* alert in late November** (snow squall and winter storm warnings are common in Muskoka) |
| Road closures | **Ontario 511** (511on.ca → Developers) | Check whether it needs a key and what the events JSON looks like. Filter to the town's bbox. |
| Wildfire | Ontario forest fire data (Ontario GeoHub) and **CWFIS** (Canadian Wildland Fire Information System) fire-danger maps | Fire risk will be low in November. Plan to show it as "Low" with real data, and use an admin post or a replayed past alert for the dramatic version. |
| Boil-water and fire bans | Town of Bracebridge and District of Muskoka websites | Usually not available as a feed, so these become **admin-posted** boards (which is part of the pitch). |

> ⚠️ **The November problem:** a "live hazard board" might show nothing dramatic during the demo. Plan for a **"Demo replay" toggle** that loads a real *past* alert (the 2019 flood, or a past fire ban) next to the live data. Tell the judges honestly that it's a replay.

### 1D. Collect content for the AI assistant

Save these into a shared Google Drive folder. Downloading public pages is research, not code.
- 5–15 key pages or PDFs from **bracebridge.ca**: garbage/recycling, fire permits and bans, parking, parks, council contacts, emergency info, visitor info.
- A list of **real hazard examples** with dates (the 2019 flood state of emergency, any boil-water advisories).
- A **photo of a roadside fire-risk sign** for the first demo slide. Use one you can legally use (one you took yourself or a Creative Commons image) and note the source.

### 1E. Design and team (paper and whiteboard only)

- Sketch on paper or in Figma: portal home (the board grid), visitor page, map with filter chips, admin "Send alert" page, drive-mode banner, network map. Figma mockups are usually fine; check the rules.
- For each Hwy 11 town, save a **header photo** from Wikimedia Commons (note the licence and author) and its **crest or logo colours**. These are what make each portal look like *that* town (see Part 2.5).
- Choose 3 **theme presets**, each with a font pairing from Google Fonts, a corner radius and a colour range.
- Pick a colour scale for hazard levels: 🟢 Normal · 🟡 Advisory · 🟠 Watch · 🔴 Warning.
- **Assign roles** (see Part 3) so nobody spends kickoff deciding.
- Confirm the **judging criteria** and whether myHighSchool.club code is allowed (assume **no**).

### Tonight's checklist
- [ ] Earth Engine registration submitted
- [ ] Gemini key
- [ ] Firebase project: web config, VAPID key, service-account JSON, Firestore on
- [ ] Vercel and MapTiler accounts
- [ ] Teammates added to the GitHub repo and the Devpost draft
- [ ] Overpass check done; hero town confirmed
- [ ] 2019 flood dates confirmed
- [ ] Hazard feed URLs bookmarked and formats checked
- [ ] Town documents downloaded
- [ ] Wireframes sketched; roles assigned
- [ ] Node, pnpm, Vercel CLI and Firebase CLI installed; iPhone iOS version checked
- [ ] Read the Rules and Judging pages

---

## Part 2: Architecture (what you'll build tomorrow)

### Stack (chosen, so there's nothing to debate)
- **Next.js (App Router) + TypeScript + Tailwind**, deployed on **Vercel**
- **MapLibre GL** (`react-map-gl/maplibre`) + MapTiler basemap
- **Firebase**: Firestore (data plus realtime), Cloud Messaging (push), Auth (admin)
- **Next.js API routes** on Vercel act as the backend, using `firebase-admin`. *No Cloud Functions*, because those need the paid Blaze plan.
- **Gemini API** (`@google/genai`) for structured output and function calling
- **Turf.js** for the drive-mode geometry
- **Earth Engine Code Editor** (in the browser) for the one-off Town Lens analysis, exported as static images

### Why no vector database
One town's documents fit easily in Gemini's context window. **Put the documents straight into the system prompt.** That saves hours compared with setting up RAG.

### Pages
| Route | What it is |
|---|---|
| `/` | **Network map**: every TownBoard town with a 🟢/🟠/🔴 status dot, linked to its portal |
| `/new` | **Generator**: type a town name and watch the steps tick off live, ending at the new portal |
| `/t/[slug]` | **Portal home**: hazard boards grid, latest alerts, notices board, chat button |
| `/t/[slug]/visit` | **"Passing through?"**: hazards, nearest gas/food/washroom/hospital, one screen |
| `/t/[slug]/map` | **Map + finder chips** + chatbot pins + (nice-to-have) hazard overlay |
| `/t/[slug]/admin` | **Admin**: Send alert, post a hazard, Town Lens |
| `/drive` | **Drive mode**: a simulated trip up Hwy 11 with the "Next town ahead" banner |

### API routes
| Route | Does |
|---|---|
| `POST /api/generate` | Geocode with **Nominatim** (send a User-Agent; at most 1 request per second) → bbox → **Overpass** places → fetch the town website text → **Gemini structured output** (welcome blurb, FAQs, contacts, visitor tips, board config) → save to Firestore. Stream progress events back to `/new`. |
| `POST /api/chat` | Gemini with the town docs and current hazards in the system prompt, plus **tools**: `find_places(category, near?)` and `get_hazards()`. Return `{text, pins[]}` so the client drops pins on the map. **This is the big AI moment.** |
| `POST /api/subscribe` | Takes an FCM token and subscribes it to the topic `town-{slug}` (Admin SDK) |
| `POST /api/alert` | Admin only. Writes the alert to Firestore **and** sends FCM to topic `town-{slug}` |
| `GET /api/hazards?slug=` | Gets the weather, 511 and fire feeds, normalises them to one `Hazard` shape and caches the result for about 5 minutes |

### Firestore data model
```
towns/{slug}            name, center[lng,lat], bbox, highwayKm (position along Hwy 11),
                        status ('normal'|'advisory'|'alert'), theme, content{blurb,faqs,contacts,tips},
                        docsText (for the chatbot)
towns/{slug}/places     id, name, category, lng, lat, hours, source ('osm'|'claimed')
towns/{slug}/hazards    type, level, title, body, source ('feed'|'admin'|'replay'), startsAt, endsAt
towns/{slug}/alerts     title, body, level, sentAt
towns/{slug}/notices    title, body, category, createdAt          (nice-to-have)
lens/{slug}             beforeUrl, afterUrl, maskUrl, bounds, stats{areaKm2,...}, summary
```
Cache the OSM places **in Firestore when you generate the town**, so the demo never depends on Overpass being up.

### Push notifications (the riskiest piece, so build it first)
1. `public/firebase-messaging-sw.js` service worker + `manifest.json` (this makes it an installable PWA).
2. The client calls `getToken(messaging, {vapidKey})` → `POST /api/subscribe`.
3. The admin clicks "Send alert" → `/api/alert` → `admin.messaging().send({topic, notification})`.
4. **Built-in backup:** the portal also listens to `towns/{slug}/alerts` with Firestore `onSnapshot` and shows a full-width red banner. So even if push fails on stage, the screen still updates instantly.
5. iOS: the site must be **added to the Home Screen** first. Do this on the team's phones **before** the demo.

### Drive mode
- Get the Hwy 11 line as GeoJSON (export it from Overpass, or draw it at geojson.io during the hackathon).
- Move a fake GPS marker along it with `turf.along()` on a timer.
- "Next town" = the nearest town whose `highwayKm` is ahead of the car's current km. When the car is inside a town's radius, switch the banner to that town.
- Read alerts aloud with `speechSynthesis.speak()`. Use big buttons in a dark UI.

### Town Lens (do it Saturday, and keep it precomputed)
1. In the EE Code Editor, load **Sentinel-1 GRD** (VV band) for the Bracebridge bbox. Make a "before" composite (early April 2019) and an "after" one (late April or early May 2019). Take the difference and apply a threshold to get a flood mask. Compute the flooded area in km².
2. Export before, after and mask as PNGs with `getThumbURL`, and download them to `/public/lens/`.
3. Feed the **numbers** (area, dates, nearby road names) to Gemini to get a plain-English summary.
4. UI: a before/after slider (`react-compare-slider`) + summary + a **"Publish to hazard board"** button (which writes a `replay` hazard).
5. **Fallback:** screenshots from the Copernicus Browser for the same dates.

### `.env.local` template (fill it in tomorrow)
```
GEMINI_API_KEY=
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
NEXT_PUBLIC_FIREBASE_VAPID_KEY=
FIREBASE_SERVICE_ACCOUNT_JSON=      # the whole JSON on one line (or base64)
NEXT_PUBLIC_MAPTILER_KEY=
ADMIN_PASSCODE=                     # simple admin gate if you skip Firebase Auth
```
Add `.env*.local` to `.gitignore`, then copy the same values into the Vercel project (`vercel env add`).

---

## Part 2.5: Site design, improving on myhighschool.club

**What myhighschool.club did:** each site was a fixed set of form fields (`heroTitle`, `storyParagraph1`, `innovationDescription`…) in one JSON config. Two large templates were each hard-coded as a single file (500–870 lines). The only customization was 2 hex colours on top of a shared dark-navy, glass and blue→purple-gradient look. Empty fields fell back to placeholder text ("ClubTech AI", "Alex Johnson").

| myhighschool.club | TownBoard |
|---|---|
| Page = fixed template plus fixed fields | **Page = an ordered list of typed boards**: `layout: [{type:'hazards'}, {type:'finder', props:{cats:[...]}}, ...]`. A registry maps `type → component`. A new board is one component, not a new template. |
| Content typed by hand into forms | **Each board pulls from a data source** (a live feed, Firestore, OSM or Gemini). Admins mostly *post*, not *fill in*. |
| Empty fields show placeholder text | **Boards with no data are hidden** (or show an honest empty state). Never ship fake text. |
| Every site looks the same; only 2 colours change | **Identity comes from the real town:** a header photo (Wikimedia Commons), its crest and colours from its existing site, and **theme presets** that change the font pairing, corner radius and density as well as colour (e.g. *Lakeside*, *Heritage Main St*, *Northern*). |
| Dark mode, glass effects and low-contrast grey text | **Civic style:** light mode by default, high contrast (WCAG AA), large type, readable in sunlight on a phone. Model it on GOV.UK or Canada.ca, not SaaS landing pages. |
| A large hero section takes the whole first screen | **The status strip comes first:** "🟢 All clear in Bracebridge" or "🔴 Boil-water advisory", then task tiles ("I need a washroom / gas / food / hospital"), then the boards. |
| A client-side app that shows a loading spinner | **Next.js server rendering:** fast first paint, findable on Google, plus an auto-generated **preview image per town** (town name + current status) so links shared in Facebook groups look good. |
| A 1,000-line settings form | **Edit on the page:** the admin sees the real portal and can show/hide and reorder boards (a stretch goal). |

**Rules that keep the network consistent:**
- **Hazard colours are fixed across every town.** Brand colours can never be red or amber. Residents learn the colours once, like road signs.
- **The shared TownBoard bar** at the top of every town site has the network logo, "← previous town / next town →" and the alert bell. Each town keeps its own identity below it.
- **Gemini outputs the layout JSON**, validated against a Zod schema, so the generator can pick boards and order them per town (e.g. a lake town gets a "Water levels" board).

Use the `impeccable` design skill in Claude Code tomorrow to set up the design tokens and review the UI.

---

## Part 3: Team split

**4 people:**
| Person | Owns |
|---|---|
| **A: Portal and UI** | Layout, board components, portal home, visitor page, network map page, PWA manifest, overall look |
| **B: Map and Geo** | MapLibre map, finder chips, "open now", Overpass → places, drive mode, hazard overlay |
| **C: AI** | `/api/generate` + the live generator screen, `/api/chat` with tool calls → pins, Gemini summary for Lens |
| **D: Backend, Push, Data** | Firebase setup, FCM end to end, `/api/alert`, `/api/hazards` feed fetching, admin page, Town Lens EE work |

**3 people:** merge A and B's UI work, and have C pick up drive mode. **2 people:** drop Town Lens and drive mode to stretch goals.

---

## Part 4: Hour-by-hour timeline

### Friday
| Time | Goal |
|---|---|
| 6:00–7:00 | Kickoff. Confirm rules and judging. Collect sponsor keys and credits. Final role check. |
| 7:00–8:00 | **D:** `create-next-app`, Tailwind, Firebase client and admin, first Vercel deploy, env vars shared. Everyone else pulls once it's green. |
| 8:00–11:00 | **D: push notification spike**, ending with a real phone buzzing from a button. **B:** map rendering Bracebridge with OSM places. **C:** chat route returning text from the town docs. **A:** portal shell and board components with fake data. |
| 11:00–2:00 | **C:** tool calls → pins JSON. **B:** filter chips. **D:** `/api/hazards` with real Environment Canada and 511 data. **A:** visitor page. |
| ~2:00 AM | **Checkpoint:** push works on at least one iPhone and one Android phone. Map shows real places. Sleep in shifts. |

### Saturday
| Time | Goal |
|---|---|
| 8:00–12:00 | Connect everything: chat pins on the map, hazards on the boards, admin alert → banner and push. **C:** the generator flow with live progress. |
| **12:00 PM** | 🎯 **All the "must build" features working on the deployed URL.** Commit and tag it `mvp`. |
| 12:00–5:00 | Differentiators. **B:** drive mode. **D:** Town Lens EE analysis → images. **A:** network map. **C:** run the generator for all 7 Hwy 11 towns to seed the network. |
| **4:00 PM** | ✂️ **Cut check:** if Town Lens isn't close, switch to a static Copernicus image pair. If drive mode isn't close, change it to a "Next town" button instead of animation. |
| 5:00–11:00 | Nice-to-haves (hazard overlay, notices board, claim-your-listing, "open now"). Polish the visuals. Mobile layout pass. |
| Night | Write the Devpost draft. Make the pitch slides (problem photo, architecture diagram). |

### Sunday
| Time | Goal |
|---|---|
| **8:00 AM** | 🧊 **Feature freeze.** Bug fixes only from here. |
| 8:00–11:00 | Rehearse the demo **3 or more times** with a timer. Install the PWA on every team phone and subscribe. Load "demo replay" data. |
| 11:00–12:00 | **Record a backup demo video**, in case the venue Wi-Fi fails. Take screenshots for Devpost. |
| 12:00–2:00 | Finish Devpost: description, tech stack, challenges, video, repo link, live URL. |
| **2:00 PM** | ✅ **Submit** (2 hours before the 4:00 PM deadline). |

---

## Part 5: Demo-day safety nets

- **Hotspot:** have one phone ready as a mobile hotspot in case the venue Wi-Fi fails.
- **Push fails** → the Firestore realtime banner still fires on screen.
- **Overpass or a feed is down** → places are cached in Firestore and hazards have a "replay" source.
- **Gemini is slow or rate-limited** → keep 2–3 cached answers for the scripted questions ("Where's a washroom near me?", "Is there a fire ban?").
- **The generator is slow live** → run it on a town that's already cached, so the steps still animate but the data is preloaded.
- **3-minute limit:** cut demo step 5 (visitor mode) or step 9 (network map) first, as `idea1-1.md` says.

---

## Part 6: Open questions to settle at kickoff
- [ ] Final team size and roles
- [ ] Do the rules allow wireframes or design files made before the event? (Usually yes.)
- [ ] Do the sponsors provide Gemini or Google Cloud credits? (Use them instead of the free-tier key if so.)
- [ ] Judging criteria and the demo length for Track 4
- [ ] Final name: TownBoard, Townsquare or MainStreet

