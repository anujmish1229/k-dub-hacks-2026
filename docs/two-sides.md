# Town Lens: the two sides

Town Lens has two front doors for two different audiences, on top of one shared map:

| | Residents side | Technical side |
|---|---|---|
| Address | `/hoy` | `/tech` |
| Who it's for | People who live by the wetland: fishers, boat guides, farmers, ranchers, families with wells | Scientists, municipalities, agencies (SINAC, the council, NGOs), journalists, judges |
| What it answers | "What does today's water mean for my day, and where should I go?" | "How is this measured, how good is it, and can I get the data and a report?" |
| Tone | A local daily guide: a status word first, places named from the village, what to do and who to ask, personal places and notes kept on the phone | Numbers with sources, methods, checks, indicators, downloads |
| Code | `web/src/resident/` (`ResidentApp.tsx`, `guidance.ts`, …) | `web/src/landing/Technical.tsx` |

Both sides read the same data as the full map (`/map/cano-negro`), so they never disagree: the residents' "almost half the water" and the technical "−53% against normal" are the same measurement said two ways.

All numbers quoted below are from the latest radar pass at the time of writing (NISAR, **24 November 2026**). The pages recompute everything from the data files, so they change with every new pass.

---

## 1. The entry screen ("/")

`web/src/landing/Entry.tsx`

- Two halves side by side (stacked on a phone). Each is a large invitation over a live preview of what's behind it:
  - **Left, residents:** the lagoon picture (today's water over a normal month) and the plain sentence. Heading "Live near a wetland?", subtitle "Your day by the wetland: fishing, boats, farming, cattle and well water, in plain words.", button **See my day** → `/hoy`.
  - **Right, technical:** the same picture with the big number (−53%, open water vs normal, the NISAR date and hectares). Heading "Here for the data?", subtitle "For scientists, municipalities and agencies: measurements, checks, downloadable data and reports.", button **See how it works** → `/tech`.
- **The choice is remembered** (in the browser's local storage, key `townlens-side`). Next time, `/` goes straight to that side. `/?choose` always shows the two halves again.
- On either side, the top bar has a **Residents | Technical** switch, so nobody is stuck on the wrong one, and an **ES | EN** language switch (the choice is remembered too).

---

## 2. The residents side (`/hoy`)

### 2.1 Purpose and rules

The residents side is a **local daily guide**, not a smaller copy of the technical page. It was rebuilt on 28 November from the brief *Town Lens — Residents Experience Redesign* around four questions: *Can I do what I planned today? Where should I go, and where should I be careful? What should I prepare for? What do I do if I notice a problem?* The brief's second version asked for **a weather app for the wetland**: a current-conditions hero, quick-glance tiles, a Water Outlook timeline, a trend graph, a "water radar" map, a real weather forecast kept apart from the water, and plans that name the person's own places. All of that is in. Its rules:

- **A status word first, always with an icon** (never colour alone):

  | Status | Colour | When |
  |---|---|---|
  | **Looks okay** / Se ve bien | green | the data shows no notable concern |
  | **Check first** / Revise primero | amber | something deserves a local check (uncertain channels, fields far from water…) |
  | **Avoid for now** / Evite por ahora | red | only with a strong, reliable signal. Never for a boat route on radar alone (a narrow channel can look dry), so today nothing uses it |
  | **Good to know** / Para saber | blue | useful context, not urgent |
  | **No recent update** / Sin datos recientes | grey | the newest pass is more than 20 days old: the old status is not reused as if it were current |

  "Safe" is never used.
- **Every recommendation says where it comes from and when:** "Latest satellite view: 24 November", "Based on past seasons" (the outlook, never called a forecast), "Community report · not yet checked". Official notices are never invented: the page says none are connected yet.
- **Plain words above the fold.** No hectares, percentages or model names until "Why are we saying this?". Distances in km from the village are fine, because that's how people give directions.
- **Places named the way people give directions:** "South of Caño Negro, 3.8 km", from the village (−84.7865, 10.8923) and a compass direction (`placeName()` in `guidance.ts`).
- **What to do, and who to ask:** SINAC for the refuge, INCOPESCA for fishing rules, ASADA or AyA for drinking water, IMN for the weather, 911 in an emergency.
- **Never name anyone, never overclaim:** the satellite can't see depth, fish, soil, crops or water quality, and every page says what its data can't tell.
- **Spanish and English for every string**, Spanish decimals with a comma. Atkinson Hyperlegible, phone first, tap targets of 44 px or more.

### 2.2 How it's built

All of it is in `web/src/resident/`:

| File | What it does |
|---|---|
| `ResidentApp.tsx` | The shell: header (logo, "Caño Negro", today's date on desktop, ES/EN, ☰ menu), the tabs **Today · Map · [camera: Check a spot] · My places · Plan** (a bottom bar on phones with the camera raised in the middle, a compact top bar on desktop; Community is in the menu, Today's local updates and every activity page), the optional welcome, a small router for `/hoy/…`, and the lagoon-teal accent the brief asks for (residents side only) |
| `guidance.ts` | **The only bridge to the science.** Reads the shared analyses (`lib/activities.ts`, `lib/risk.ts`, `outlook()` in `lib/frames.ts`, `dryMonths()` in `lib/meaning.ts`, the turbidity signal, `water-risk.json`) and turns them into a `Briefing`: per activity a status, the answer, places, what to do, what to watch for, what's ahead, the "why" lines (numbers and date), evidence type and a map. It changes no threshold and recomputes nothing; the map and `/tech` show the same results. Also `planFor()` (Plan) and `placeContext()` (My places) |
| `Today.tsx`, `MapPage.tsx`, `Activity.tsx`, `Places.tsx`, `Plan.tsx`, `Community.tsx` | The pages |
| `weather.tsx` | The weather-app parts of Today: the hero (`LagoonArt` draws the real lagoon as a smooth shape from the radar cells), the quick tiles, the Water Outlook timeline, the trend graph, the weather card |
| `forecast.ts` | The weather forecast (Open-Meteo), see 2.10 |
| `sdg.tsx` | "Your wetland · UN SDG 6" on Today (2.5, item 9) |
| `backup.tsx` | **Where backup water could come from** (2.6, farming): real sources by distance, with a map, a ruler and cards; `backupSources()` in `guidance.ts` |
| `check/` | **Check a spot** (2.5c): `CheckPage.tsx` (the flow and the report), `engine.ts` (questions, colour reading, verdict and plan), `exif.ts` (the photo's own location and time), `Spot3D.tsx` (the 3D spot, three.js loaded only here) |
| `ui.tsx` | Status pill, icons, the maps, the "Why" box, buttons |
| `store.ts` | What a person keeps on their phone (see 2.8) |

The maps are static images drawn with the report's canvas (`reportMap()` with a lighter photo and larger labels for phones), so they work on old phones without WebGL. While the pointer is on a map, the wheel or a pinch zooms the map (not the page), dragging pans, and +/− buttons do the same; phones pinch with two fingers. The briefing is built once and carries both languages, so the language switch is instant. `/hoy` loads in its own chunk (about 52 kB gzipped plus the shared code), without the live map or the 3D model.

The briefing also carries what the weather-app parts need, all read from the shared data:
- `condition`: from open water ÷ the month's usual. More than 1.15 is high, 0.85 to 1.15 usual, 0.6 to 0.85 low, under 0.6 very low. A pass older than 20 days is "stale".
- `trend`: against the previous view on the same orbit.
- `series`: every observation with its month's usual range.
- `outlookMonths`: the three-month outlook with each month's usual range.

### 2.3 Addresses

| Address | Page |
|---|---|
| `/hoy` | Today |
| `/hoy/map` | The water map |
| `/hoy/check` | Check a spot (photo → place → questions → your check) |
| `/hoy/places` (`?add=field` opens "Add a place") | My places |
| `/hoy/plan` (`?a=boating`) | Plan |
| `/hoy/community` (`?kind=channel_blocked`) | Community |
| `/hoy/farming`, `/hoy/boating`, `/hoy/fishing`, `/hoy/livestock`, `/hoy/home-water`, `/hoy/tours` | Activity pages (roads are a section of `/hoy/home-water#roads`) |

### 2.4 The welcome (first visit, skippable)

1. **"What do you use the wetland for?"** (several): Farming, Fishing, Boats / guiding, Cattle / livestock, Living nearby, Birdwatching / tourism, Just exploring.
2. **"Are there places you want to keep an eye on?"**: My farm or fields, My pasture, My usual boat route, A fishing area, My home / well, or Skip for now. Picking one goes straight to "Add a place".

No address, no name. The choices only reorder Today. Someone who skips still gets the full overview. "Change my activities" in the menu reopens it.

### 2.5 Today: a weather app for the wetland

Top to bottom:

1. **The wetland right now (the hero).**
   - "Caño Negro · Saturday 28 November", then the condition in large type: *Much lower than usual*.
   - Under it, the lagoon line ("about half the open water it usually has at this time of year") and the trend ("↓ Less water than on 12 November, the previous view").
   - A **Satellite observation · 24 November** label and **Listen**.
   - The picture is the real lagoon: today's water in bright aqua over its usual extent for the month in pale white, with the rivers, the refuge line and the village. It's drawn from the radar cells as a smooth shape, not a stock image.
   - The panel's colours follow the data: deeper blue with more water, warmer and sandier (more exposed shore) with less, grey when there's no recent view. No water level in centimetres is ever shown: Town Lens measures extent, not depth.
2. **Three quick-glance tiles.**
   - **Water trend:** Falling / Rising / Steady, since the previous view.
   - **The person's first activity:** for example "Field water · Check first · 3 fields to check"; "Boat access" when none is chosen.
   - **Season ahead:** Below usual / Near usual, December to February, past seasons.
3. **Good evening, Caño Negro.** What today means for the person's activities, then at most three things to check (flagged activities, then roads), each with its status and a link.
4. **Weather**, from Open-Meteo, in its own sky-blue card (see 2.10).
5. **Water outlook.**
   - A timeline you can tap or drag: **Now (observed) · Dec · Jan · Feb (outlook)**.
   - **Now** shows the latest view over the usual. A month shows *what that month usually looks like* (cells wet in half or more of that month's past maps), Below / Near / Above usual as words, and a conditional planning prompt for the person's activities ("If your farm depends on nearby surface water, check your backup supply early").
   - Labelled "Seasonal water outlook · not a weather forecast" and "A planning prompt, not a guaranteed prediction".
6. **What are you doing today?** Six tiles, the person's first. Each opens **its plan** (2.7).
7. **How the water has changed.** A graph of every real satellite view (25 so far, June to November):
   - a dot per view, joined by lines;
   - the month's usual range shaded;
   - the outlook as a separate dashed section after an "Observed | Outlook" line.
   - A switch shows **water area** (ha) or **compared with usual** (% of the month's median, with a 100% line).
   - Tapping a dot gives its date, a plain reading ("about half of usual (363 ha)") and a link to that view on the full map. The same numbers are in a hidden table for screen readers.
8. **The wetland today / Your places**: the map with today's water, the village and saved places.
9. **Your wetland · UN SDG 6**: what each water target means at Caño Negro, in residents' words. Each target is a card with its plain name and a link:
   - **6.6** the lagoon, in the plain water line, with a link to how indicator 6.6.1 is measured on the technical side;
   - **6.3** the water's colour on the last clear day, with a link to the map's Colour layer;
   - **6.1 and 6.2** drinking water and sanitation;
   - **6.4** using water wisely, linking to the farm water-saving tips when the lagoon is low;
   - **6.b** your part, linking to Community.

   Then **what you can do for the wetland** (no new drains toward the lagoon, keep waste and chemicals out, keep cattle off soft edges, report a new ditch, pump or dead fish to SINAC without confronting anyone). And **where the water comes from and goes** (6.5, explained, not measured): Río Frío → Caño Negro lagoon → Los Chiles → the Río San Juan basin, shared with Nicaragua, with "Town Lens doesn't measure upstream yet".
10. **Local updates**, each labelled by source:
   - **Since your last visit:** "There's a new satellite view since your last visit", or "Nothing new has been observed".
   - Town Lens data notices (drainage, water colour).
   - The person's latest note.
   - A Community prompt.
   - "Official notices: none connected yet".

**Today, 24 November pass:** much lower than usual (about half), going down since 12 November; Farming and Boats are Check first, Roads Looks okay, Fishing / Home / Tours Good to know, Cattle Looks okay; the outlook is below usual for December and January.

### 2.5b The water map (`/hoy/map`)

Like a weather radar, for water.

- **Picture and layers:** the satellite photo with one water layer at a time, chosen from a small floating control.
  - **Now:** the water on an observation (open water, and water under plants).
  - **Usual:** where water usually is that month (`usualUrl()` in `lib/frames.ts`).
  - **Changes:** against the previous view on the same orbit, water that appeared in blue and water that went in hatched ochre (`changeUrl()`, the same function the full map uses).
  - **Colour (SDG 6.3):** the water's colour on the last clear day before the chosen view. It uses the turbidity images on the site grid (Sentinel-2, 20 clear days), opens zoomed on the lagoon, has a clearer-to-cloudier legend and says "a colour signal, not a water-quality test". `/hoy/map?layer=colour` opens it.
- **Markers:** **My places** toggles the saved places. "More map details" adds the activity places (F1–F3, W1–W2, P1–P3, the boat route's other ways in…) and links to the full technical map.
- **Timeline:** a dot per real observation, placed by date, with **Play** stepping through them one by one. Nothing is filled in between. The outlook months sit apart at the end as dashed chips and show the usual-water layer for that month.
- **Under the timeline:** a summary of what the image is, its evidence label and a legend.
- **Tapping:** tap a marker or any spot and a sheet slides up. It shows the status, the distances to water now, usual and year-round (or the activity's own line), the date, and **Save place** / **See details** / **Note what I see** (the spot is carried over).
- **Water is changing here:** the previous view and the latest around the lagoon, with a divider to drag. Each date is shown on its image, with "these are satellite images from those days, not live".

### 2.5c Check a spot (`/hoy/check`): your photo, next to what the satellite saw

The camera button in the middle of the phone's bottom bar (and "Check a spot" in the desktop bar, and a card on Today) turns a photo into a field check. It borrows from:
- **Camera-first apps that turn a photo into an answer:** Google Lens, PictureThis, Plantix.
- **Water citizen science:** EyeOnWater's colour scale and CrowdWater's virtual water-level gauge.
- **One-question-per-screen interviews:** TurboTax, Merlin Bird ID.

What's new here is that the person's photo is set against the satellite at that exact spot. **Everything runs on the phone; the photo is never uploaded.**

1. **Photo.** Take one (camera) or choose one (gallery), or skip ("just check a place"). Tapping the water gives a rough **colour reading**: the average colour in a small circle, sorted into Clear or blue / Green / Yellow-green / Brown or tea / Milky or grey, each with a plain meaning. It's labelled "light, shade and the phone change colours: not a water test". The photo's own EXIF location and time are read when present (`exif.ts`); many phones strip the location, so this often finds nothing.
2. **Place.** From the photo, "I'm there: use my location" (the browser asks), or a tap on the zoomable map. An approximate spot is enough.
3. **Questions, one per screen.** A choice moves on by itself, and Back undoes it.
   - **What's in your photo?** A channel, the lagoon or its shore, a field, a pasture, a well, a road, wildlife, or something unusual.
   - **What do you want to do there?** Only the options that fit: boat, fish, water crops, water cattle, use the water at home, cross, watch birds, or just report.
   - **When?** Today, this week, later this season.
   - **The water compared with usual.** Five levels or "I don't know", shown on a post-in-the-water gauge that moves.
   - **Anything unusual?** Colour, smell, dead fish, foam or oil, plants blocking, a new ditch or pump, trash, or nothing.
4. **Your check** (`engine.ts`, read through `spotFacts()` in `guidance.ts`):
   - **The answer:** a status in the usual words and a headline for the intention. "Avoid for now" only when the person's own eyes and the satellite both point to too little water for a boat, or water is over a road. For "use this water at home" it's always Check first ("No photo or satellite can tell if water is safe to drink").
   - **You and the satellite**, side by side. What you see against what the satellite saw on its last pass at that spot (open water / under plants / none, and whether water is usually there), with = (agree), ≠ (different: "the satellite sees in 20 m squares and can miss narrow channels… what you see on the ground counts") or ? (not compared).
   - **Your spot on the map:** today's water, the spot, and lines to the nearest water now, the usual water and year-round water, with the distances in the legend.
   - **Your spot in 3D** (`Spot3D.tsx`): the Copernicus elevation around the spot (about 4 km, relief exaggerated) coloured with today's water or the usual water, a pin with a pulsing ring, the camera slowly circling (still with reduced motion; drag to turn) and a north arrow. No water depth or level is shown.
   - **The water in your photo:** the colour bar with a pin, its meaning, and the satellite's lagoon-wide colour on the last clear day (SDG 6.3).
   - **Your plan in three phases:** Before you go / At the spot / Afterwards, built from the intention, the timing and what was found.
   - **Who to tell:** SINAC, the municipality, the ASADA or AyA, 911, depending on the flags.
   - **What to keep in mind**, and **Why are we saying this?** with the SDG 6 labels.
   - **Actions:** save the check (on the phone, `townlens-resident-checks-v1`, up to 20, reopened from the start screen), save the place, add it to Community notes, share it as text, change the answers, or start a new check.

### 2.6 The activity pages

Every page has the same order: **the answer** (a question, a headline, a status, two sentences, the data date), **where** (a map cropped to the places, a legend, named places), **your places** of that kind, **what to do** (a checklist), any extra short lists ("After a flood", "Who to contact", "Save water while the lagoon is low"), **what to watch for**, **looking ahead** (when useful), **Why are we saying this?** (numbers, method, date, a link to `/tech#proof`, and the **UN SDG 6 targets** the page serves as labels: farming 6.4 and 6.6, boats, fishing and birds 6.6, cattle 6.4 and 6.6, drinking water 6.1 and 6.2) and **Note what I see**. The analysis is the same code as the map's "Plan your day", so a resident and a scientist see the same places.

#### Boats: "Can I take my boat out?"

- **How:** a least-cost route on the radar map from where the Río Frío enters the refuge (−84.7393, 10.9459) to the lagoon (−84.7835, 10.885), ported from the iPhone app. A step costs 1 through open water and 4 through water under plants. An OSM channel the radar reads as dry costs 6 and counts as **uncertain**. Dry ground costs 80.
- **Status:** Check first ("Possible dry section on the route") when more than 0.3 km looks dry. Check first ("Check your route before leaving") when the uncertain part is more than half the open part. Otherwise Looks okay. Never "Avoid".
- **Map legend:** Looks open in the image / Uncertain: check locally / Possible dry section / On foot from the road (only the line types on the map).
- **Another way in:** water still connected to the river (when part is dry), and land access from the nearest road ("Reaching water by land doesn't mean a boat can travel safely from there").
- **Before you go:** ask someone who knows today's channels; check depth and submerged logs in person; don't assume wet means deep; tell someone your route. **Watch for:** "This is not a depth chart or a safety guarantee."
- **Today:** Check first. About 1 km looks open, 9.9 km uncertain, almost none dry. Land access by the village, 0.4 km to open water.

#### Fishing: "Where might it be worth checking?"

- **How:** open-water areas of 5 ha or more, ranked by size × how often they've held water since 1984 (JRC). The top three (P1 to P3), with distance to the nearest road.
- **Wording:** "Areas worth checking", never "where the fish are": the satellite can't show fish, depth or whether fishing is allowed. Check the rules with SINAC or INCOPESCA; with less water, keep to size limits and closed seasons.
- **Today:** P1 south of Caño Negro, 3.8 km; P2 southeast, 1.2 km; P3 southwest, 3.2 km.

#### Farming: "Where should I check my fields?"

- **Fields to check:** crop blocks of 10 ha or more (ESA WorldCover) whose fields sit more than 1 km from water that lasts through the year (an OSM river, or water in 75%+ of years). Same rule as the map's At risk tool. **Today:** F1 to F3, 12, 6.8 and 9.2 km out, 3 to 3.7 km from year-round water.
- **Water access looks better:** crop fields within about 300 m of that water (joined like the farm screening, 5 ha or more, nearest the village first). **Today:** W1 and W2, east of Caño Negro.
- **Before the dry months:** check your well or pond, pumps and storage; a backup water plan; no new ditches toward the lagoon. **Looking ahead:** the dry months (March to May) and whether the next months may stay low.
- **Save water while the lagoon is low (SDG 6.4)**, only when the lagoon is low or the next months may be:
  - store water early;
  - fix leaking pipes, hoses, tanks and troughs;
  - water early or late, when less is lost to sun and wind.

  It's marked "General water-saving tips, not crop advice: for your crops, ask your local MAG office". It still needs a local expert's review before it's presented as advice.
- **Where backup water could come from (SDG 6.4)**, everywhere the site says to plan a backup water source. That's this page (pick a saved field or F1–F3), the Cattle page (saved or flagged pastures), a saved field or pasture that needs a check in My places ("Backup water options"), the Plan step "Make a backup water plan" (it links here), and a Check a spot report for watering crops or cattle. `backupSources()` in `guidance.ts` uses the same masks as the farm screening.
  - **Real places**, numbered by distance:
    - the nearest **water that lasts through the year** (JRC 75%+ or a river), named when it's a river (OSM names such as Río Frío or Caño Los Patos);
    - the nearest **named river**;
    - when it's clearly closer, **water there now** in patches of 1 ha or more, marked "may dry up".
  - **Each place shows:**
    - a line on a map (solid blue all year, dashed blue river, dashed ochre may dry up);
    - a marker on a distance ruler;
    - a card with distance and direction ("3.2 km southwest") and how reliable it is;
    - "Getting it there" by distance: a hose or short pipe (≤0.3 km), a pump and long pipe or drums (≤1.5 km), or a trailer tank or a pond filled in the wet months (further). For cattle: walk on firm ground when ≤0.5 km, otherwise pipe or carry it to a trough.
  - **Other ways to have water ready:** rain tanks (the site's wet months, November to January), a storage pond filled before the dry months (March to May) or a tank and trough for cattle, a well, and MAG or neighbours.
  - **The note:** taking water from a river, the lagoon or a new well usually needs a permit (a concession) from MINAE's Dirección de Agua; distances are in a straight line.
- **Watch for:** it doesn't measure soil, crops or harvests, or whether irrigation water is legally available.

#### Cattle: "Is water within reach of my pasture?"

Grassland blocks of 20 ha or more, flagged when more than 1 km from water today and at least 0.3 km further than usual. **Today:** none, Looks okay. Steps: check troughs, pumps and wells; keep cattle off soft wetland edges; when the lagoon is low, fix leaking troughs and float valves (6.4). Watch for: "a landscape-level screening, not the water available to each animal".

#### Drinking water and sanitation: "Is my drinking water at risk?" (SDG 6.1, 6.2)

Address `/hoy/home-water` (unchanged).
- **The answer:** when water is high, "protect your well and latrine"; when low, "a good time to check your well and latrine". When the lagoon rises, floodwater can reach wells, latrines and septic tanks and mix them.
- **Household checklist:**
  - stored water covered and off the floor;
  - latrines and septic tanks well away from the well and downhill from it ("a common guide is at least 30 m");
  - the well capped, with rain running away from it;
  - handwashing with soap.
- **After a flood:** don't drink well water until it's tested (boil or treat it meanwhile); clean and disinfect the well head and tanks; throw away food and water that touched floodwater; ask your ASADA or AyA to test.
- **Who to contact:** your ASADA (the community water association), AyA for drinking-water guidance and testing, the Ministry of Health for health concerns, the municipality or SINAC for flooding or the refuge, 911.
- **Watch for:** "Only a lab test can say whether your water is safe to drink. This page never says it is."
- **No household points are shown.** The 261-place drinking-water screening (6 high, 15 medium) appears only as counts in "Why".
- **Roads** live here: OSM roads against open water in patches of 2 ha or more, runs of about 65 m or more, bridges left out. Today: no significant flooding, "That doesn't guarantee a road is safe. Never drive through moving or unknown-depth floodwater."

#### Birds and tours: "Where might birds be feeding?"

Freshly exposed mud (dry now, wet in half or more of years, within about 60 m of today's water, 3 ha or more), called **possible feeding areas**, not sightings. Watch from a distance; keep off soft mud.

### 2.7 Plan

"What are you planning today?", with one chip per activity (the person's first), then **YOUR PLAN · FARMING** with a heading ("A few things to check today", "Check before heading out"…). Then a short numbered list **built only from today's conditions**:
- **The person's own places first, by name**, when their water context says Check first. For example "Check Hill field's water access. Water that lasts through the year is far from here…". A saved field uses the farm screening's rule (more than 1 km from year-round water); other places use "farther from water than usual".
- **Then today's steps** from `planFor()`. "Check the fields that are farther from water" only appears when fields were flagged; "Ask someone who knows the uncertain channel sections" only when the route is Check first.
- **Then the weather:** "Rain likely from 7 AM to 3 PM (up to 92%). Wind up to 12 km/h", tagged *Weather forecast · Open-Meteo*. If the forecast can't be reached it says so.

Each step is tagged Today / This week / Your place. **What if I wait?** shows only with a supported reason. Ticks are kept on the phone for the current satellite view (`townlens-resident-plans-v1`), and a new view starts a fresh list. **Share this plan** sends it as plain text (the phone's share sheet, or copied).

### 2.8 My places (private, on this phone)

- **Add a place:** pick a kind (farm or field, pasture, boat launch or route, fishing area, home area, road crossing, birdwatching spot), **tap the map roughly where it is**, name it, add a note.
- **Each place shows:** its status and one action ("Check your well or storage pond before relying on surface water"), then three distances measured with the same thresholds as the activities (`placeContext()`):
  - nearest water on the latest view;
  - usual water at this time of year (JRC 50%+, plus rivers);
  - water that lasts most of the year (JRC 75%+, plus rivers).
- **Then:** the data date, the note, See on map, Edit, Delete.
- **Privacy:**
  - no name or address;
  - an approximate spot is enough (and is what's asked for home or well);
  - nothing is sent anywhere;
  - delete each place, or everything with "Clear my data" in the menu.
- **Storage keys** (local storage, versioned):
  - `townlens-resident-preferences-v1`
  - `townlens-resident-places-v1`
  - `townlens-resident-notes-v1`
  - `townlens-resident-plans-v1` (plan ticks)
  - `townlens-resident-lastseen-v1` (the newest view seen, for "since your last visit")

### 2.9 Community: "Tell us what you see"

- **The note form:**
  1. **What you noticed.** Water has gone down here; a channel is blocked or hard to pass; a road is flooded; dead fish or unusual water colour; a new ditch, canal or pump may be changing the water; wildlife or bird sighting; something else.
  2. **Where, optionally.** An approximate tap on the map.
  3. **A few words.**
  4. **A photo, optionally.** It's shrunk to a small JPEG, so it fits on the phone.
  5. **"I'd like this shared once sharing opens."**
- **Private notes first.** Every note is labelled **"Community report · not yet checked"**.
- **No public sharing yet.** It needs someone to check reports first, and the page says so ("Recently reported nearby" explains why it's empty).
- **"New ditch" warning.** That choice adds: describe what you see, not people; don't name or confront anyone; report it officially to SINAC.
- **If it's urgent:** 911; SINAC (Arenal Huetar Norte Conservation Area); ASADA / AyA.

### 2.10 The weather forecast (a separate source)

`resident/forecast.ts` fetches the next 24 hours for Caño Negro village from **Open-Meteo**: temperature, chance of rain, rain, sky (WMO codes) and wind.
- **What's sent:** only the village's public coordinates; nothing about the person. It's cached for 30 minutes in the tab.
- **The card:** the sky now, a one-line summary (when rain is likely, the strongest wind), and a sideways strip of the next 24 hours.
- **Labels on every view:** "Weather forecast · separate from the water", the provider, the time it was fetched, "It's the weather, not the water: it doesn't say how deep a channel is", and a link to the **IMN** for official warnings.
- **Kept apart from the water:** the forecast never changes a water status, and it never merges with the outlook.
- **When it fails:** the card says it's unavailable and shows no values.
- **Terms:** Open-Meteo is free for non-commercial use with attribution (CC BY 4.0). A commercial launch would need its paid plan or another provider.

### 2.11 What the residents side deliberately leaves out

The radar method, accuracy scores, SDG indicators, the detector's rule, the turbidity index, file downloads and the report builder (all on `/tech` or the full map). It also leaves out push alerts, public community reports and official notices, which need a backend, moderation and a verified source. From the brief's weather-app ideas, not built yet: the header's place selector (switching the hero to a saved place), "Ask Town Lens", a seasonal calendar, community knowledge markers and saved-place alerts.

---

## 3. The technical side (`/tech`)

### 3.1 Purpose

The technical side is for people who need to **trust, reuse or act on** the numbers: researchers checking the method, municipalities and SINAC preparing decisions, NGOs and journalists, hackathon judges. Every number on it is read from the data and shown with its source.

### 3.2 The page, top to bottom

1. **Headline and the live product.** "Wetland water, measured through the clouds." The text explains that NASA-ISRO's NISAR radar sees Caño Negro every 6 days, and that Town Lens turns each pass into a checked measurement against normal. There are buttons for **Open the map** and **Measure another wetland** (`/americas`). A live map (the Lens view; the radar picture if the device has no WebGL) carries the big number: **−53%** open water vs the month's normal, NISAR 24 Nov 2026, 295 + 72 ha.
2. **How it works**, four maps drawn from the real data:
   - **The radar pass.** NISAR sees through cloud and under plants, and a dark echo means water.
   - **The check.** NASA's OPERA map for the same time; if they disagree, there's no number.
   - **Normal.** Where there's usually water this month, from the monthly maps since 2024.
   - **The result.** The plain sentence.
3. **What you can check**, a table with a source for every row:

   | Row | Value today | Source |
   |---|---|---|
   | Radar passes measured | 25, 2026-06-21 to 2026-11-24 | NASA ASF DAAC, NISAR L2 GCOV |
   | Agreement with NASA OPERA (F1) | 0.68 to 0.89 | OPERA DSWx-S1, ±3 days |
   | Monthly maps for normal | 26, since 2024-08 | OPERA DSWx-S1 |
   | Today, against normal | −53%, 295 ha open water | NISAR 2026-11-24 |
   | SDG 6.6.1, water extent | −58% vs 2024-11 (295 / 700 ha) | NISAR vs OPERA, same month |
   | Drainage detector | 0 areas flagged on the latest passes | rule in 3.3 |
   | Turbidity signal (SDG 6.3) | NDTI −0.061 on 2026-10-26, usual; baseline median −0.024, n = 20 | Sentinel-2 L2A |
   | Historical record | 31 years and 145 months with a view (1984-2021) | JRC Global Surface Water v1.4 |
   | Watched wetlands | 9, plus any area drawn in the Americas | `pipeline/sites.json` |

4. **Data and downloads.** Every file the site runs on, on the site grid (800 × 900 cells of about 22 m, WGS84), free to reuse with the sources cited (see 3.4).
5. **For municipalities and agencies**, four cards, each opening the right tool:
   - **A dated, sourced report.** Pick what goes in and save it as a PDF for SINAC or the council. The link (`/map/cano-negro#v=result&report=1`) opens the report builder directly.
   - **At risk, with solutions.** Places losing their water, crops far from water and homes at drinking-water risk, each with a first-look solution drawn on the map.
   - **The future, with scenarios.** A month-by-month projection under dry or wet years and upstream use, with the zones that could dry out.
   - **Any wetland in the Americas.** Draw an area and measure it with NISAR, or open one of the 9 watched wetlands.
6. **The SDG line.** "UN indicator 6.6.1, for one community, every 6 days": open water at Caño Negro against the same month of the 2024 baseline, and the supporting targets 6.4 (lack of water), 6.3 (turbidity), 6.1 (drinking-water risk) and 6.b (community participation).

### 3.3 Methods, in short

- **Water on a pass (NISAR).** NISAR L2 GCOV (HH and HV), read over HTTPS for the refuge only. Lee speckle filter. Open water by Otsu threshold, clamped to −24 to −14 dB. Water under vegetation from bright HH with a large HH − HV. Small blobs removed. Resampled to the 0.0002° site grid. Hectares counted inside the OSM refuge outline.
- **Normal.** OPERA DSWx-S1 open water for the same calendar month (low, median and high from the monthly maps). The comparison is open water against open water, like with like.
- **The check.** Each pass is scored against the nearest OPERA map within 3 days that sees most of the refuge (F1 over open water). Sites whose passes agree less than 0.6 show no number.
- **SDG 6.6.1.** This pass's open water against the same calendar month in the first year of OPERA monthly maps (November 2024: 700 ha). A place whose maps only start this year has no baseline, and the line is hidden.
- **Drainage detector** (`pipeline/townlens/flags.py`). Flags cells that meet all of these:
  - inside the refuge;
  - usually wet in the pass's month (wet in half or more of the earlier OPERA maps for that month; JRC 50%+ where there are none);
  - dry on 3 or more passes in a row on one track (only passes that saw 98%+ of the outline extend a streak);
  - in zones of 10 ha or more;
  - at least 0.5 drier than ground within 500 m that is normally just as often wet. This last test is what tells local draining from a whole lagoon shrinking in a drought.

  Today it flags nothing. Four zones went dry 3+ passes in a row, but all on the lagoon's retreating rim. Output goes to `flags.json`, in the iPhone app's format. Until a real flag appears, the map shows two labelled examples (PD-01, PD-02) with their fix plans, and they never count as findings.
- **Turbidity** (`pipeline/townlens/turbidity.py`). Sentinel-2 L2A (Collection 1, Element84 Earth Search), red and green bands, NDTI = (red − green) / (red + green), on water pixels on days when at least 60% of the lagoon bed is cloud-free.
  - Levels are set against the site's own clear days: above p75 is "higher", above p90 is "much higher".
  - Clear days cluster in the dry season, when shallow water reads cloudier.
  - It is a signal, not a chemical test.
- **History by year and month** (`pipeline/townlens/jrc_history.py`). JRC Global Surface Water yearly classification and monthly history 1984-2021, read as small windows of JRC's open-data GeoTIFFs.
  - "Seen" is measured over JRC's ever-wet zone inside the outline (1,058 ha), because JRC leaves cells that were never water blank on purpose.
  - Years with no Landsat view (1985, 1988, 1992-1995) show an empty map. 2021 is not published. 2022-2023 have no maps in either source.
- **The future** (`web/src/lib/future.ts`). Each calendar month's normal comes from the OPERA monthly maps.
  - Today's difference from normal fades at the outlook's 70 / 45 / 25%, then eases off.
  - Dry and wet years (−35% / +30%) and upstream use (+10% / −15%) are **illustrative scenarios**, round numbers inside the range this place has seen (−84% to +53% of normal since 2024).
  - Each month's map fills the cells most often wet in that month first.
- **Daily activities** (`web/src/lib/activities.ts`): the rules in 2.3.

### 3.4 Data files

| File | What it holds | Made by |
|---|---|---|
| `passes.json` | Every measured NISAR pass: date, track, open water, water under vegetation, coverage, the month's normal, % vs normal, F1 against OPERA, overlay image. It ships inside the app, so the page generates the download. | `run.py passes` |
| `history.json` | Monthly open water since August 2024 (OPERA DSWx-S1), each month's map, and the normal range per calendar month | `run.py history` |
| `jrc-history.json` (+ `jrc-years/`, `jrc-months/`) | Water by year (permanent and seasonal ha) and by month (water ha) 1984-2021, with the share seen and a map for each | `run.py jrc-history` |
| `flags.json` | Possible-drainage detector output: id, hectares, first seen, passes dry, centroid, ring (the same format the iPhone app syncs) | `run.py flags` |
| `turbidity.json` (+ `turbidity/`) | NDTI per clear day (median, p90, water pixels, clear share, level, map) and the baseline percentiles | `run.py turbidity` |
| `water-risk.geojson` | Drinking-water risk at each mapped home or settlement, with its factors (flood zone, low ground, farm share) | `run.py water-risk` |
| `osm-refuge.geojson` | The refuge outline used to count hectares | `run.py site-base` / OSM |

### 3.5 Limits, stated on the page and in the report

- Radar can't measure depth: "passable" is not "deep".
- Possible drainage is a flag to check on the ground, never proof, and it names no one.
- The turbidity signal works only on clear days and is not a water-quality test.
- The outlook and the future are projections from past patterns, not weather forecasts.
- Solutions on the map are first looks for SINAC and the community. Any work needs a site visit, a technical study and a permit.

---

## 4. How the two sides connect to the map

The full map (`/map/cano-negro`) is shared. It opens on **Water now**, with the record card, the demo path (the pass → against normal → the future → the report) and the toolbar:

- Create report
- Future
- Plan your day
- At risk
- Select area
- Simulate
- Possible drainage
- Drinking water
- How do we know?
- For residents

A Google Maps-style layer picker covers Water now / Lens, History (any year or month), Terrain, 3D and Satellite.

- **Residents** reach it from "See it on the map". The residents page is the same analysis as **Plan your day** and **For residents**, written for the day instead of for the map.
- **Technical visitors** reach it from "Open the map" and the agency cards, which deep-link into the report builder (`#report=1`), At risk (`#t=risk`) and the Future (`#t=future`).

---

## 5. Where it runs

- **Live:** https://town-lens.vercel.app (Vercel project `town-lens`). It is **not connected to GitHub**: it updates only when someone runs `cd web && npm run deploy` (needs `npx vercel login` once).
- **Measuring a new area anywhere** needs the measuring server (`pipeline/serve.py`) with an Earthdata login, so it works on the team's laptop. The hosted site explains this and offers a pre-measured area (Lake Istokpoga).
- **Code:** the residents and technical pages sit on Anuj's `landing-overhaul` redesign (the entry screen, the light palette, the Atkinson Hyperlegible font), merged with `main`.
