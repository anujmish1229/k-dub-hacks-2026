# Satellite Plan: Town Lens

*The satellite part only. This expands feature 7 ("Town Lens") in `idea1-1.md` and the Town Lens section of `PLAN.md`.*
*Written Nov 26, before kickoff. It's planning only: no code here, and none should be written before Fri 6:00 PM.*

---

## TL;DR

- **What it does:** shows a town where the water is (and where it went) using a **radar satellite that sees through clouds**, then explains it in plain language for residents and the town office.
- **SDG hook (Track 1):** **SDG target 6.6**, measured by **indicator 6.6.1: "change in the extent of water-related ecosystems over time."** That's exactly the number Town Lens outputs (km² of water before vs after). Target **6.b** (local communities taking part in water management) is the bridge to the portal (Track 4).
- **Build first:** (1) the **x-ray lens** over a cloudy photo, (2) the **hover card** ("water here? how sure? why?"), (3) **flooded roads / safest route**.
- **Cut first:** head and hand tracking, the 3D hero, the time strip.

---

## 1. What the satellite part is for

**The problem:** rivers, lakes and wetlands flood, shrink or drain, and the people who depend on them often find out too late.
- Normal satellite photos can't see through clouds, and the places that flood are usually the cloudiest at exactly the wrong time.
- Official water reports are slow and zoomed out: whole countries or river basins, often once a year. Nobody makes them for one small town.

**What Town Lens does:** measures how much water a place has and how that changed between two dates, even under cloud, and turns it into something a resident can read in ten seconds.

---

## 2. SAR in plain words

- **Normal satellites are cameras.** They need daylight and clear skies.
- **Radar (SAR) is a flashlight.** The satellite shines its own invisible microwave beam at the ground and listens for the echo. It works at night and through clouds.
- **Water looks black on radar.** Calm water acts like a mirror and bounces the beam away, so almost no echo comes back. Land is bumpy and sends some back, so it looks grey.
- **So finding water = finding dark patches.** Compare two dates: grey that turned dark means **it flooded**; dark that turned grey means **the water drained away**.

### Glossary

| Term | What it means |
|---|---|
| **SAR** | Synthetic aperture radar. Just think "radar satellite." |
| **Sentinel-1** | Europe's radar satellites (free data, in Google Earth Engine). **This is what Town Lens uses.** Passes over each spot at least every 12 days. |
| **NISAR** | The new NASA + India radar satellite (launched 2025). SAR-Pulse used it. It didn't exist yet in 2019, so it can't show the Bracebridge flood. |
| **C-band / L-band** | The size of the radar wave. Sentinel-1 is **C-band** (about 5.5 cm): bounces off leaves, so it sees less under trees. NISAR is **L-band** (about 24 cm): passes partly through leaves. |
| **Backscatter** | How much echo comes back. Basically the brightness of the radar picture. |
| **dB** | The brightness scale. −3 dB means the echo dropped to about half. |
| **VV / VH / HH** | Which way the wave wiggles going out and coming back, like polarized sunglasses. Sentinel-1 over land gives **VV** and **VH**; VV is the usual pick for water. |
| **GRD** | The Sentinel-1 product in Earth Engine. It's already calibrated, terrain-corrected and in dB, which saves a lot of work. |
| **Speckle** | Radar pictures are grainy, like TV static. You smooth it before measuring. |
| **Threshold** | The cutoff: "darker than this = water." Can be picked automatically (Otsu's method) or by hand. |
| **Flooded forest / double-bounce** | Under trees the beam hits the water, then a trunk, then comes straight back (a bank shot in pool). Flooded forest looks **bright**, not dark, so it's easy to miss. C-band misses more of it than L-band. |
| **JRC Global Surface Water** | A 35+ year map of where water normally is, made from Landsat photos. It's in Earth Engine, and it's the dataset behind the UN's 6.6.1 reporting. Use it to tell **normal** river and lake water apart from **flood** water. |
| **F1 score** | A 0–1 grade for how well two water maps agree. 0.9 is great; 0.55 is "meh." |
| **Confidence** | How sure we are about a spot. |

**The big limit:** radar tells you **whether** water is there, not **how deep** it is.

---

## 3. How it fits the SDGs (Track 1)

Track 1 asks for a problem affecting people in North or South America, tied to an **official target under SDG 6, 12 or 14**. SDG 6 is the fit. Skip 12 (a stretch) and 14 (only works for a coastal town).

### Target 6.6: protect water-related ecosystems (wetlands, rivers, lakes)
- The UN checks this target with **indicator 6.6.1: "change in the extent of water-related ecosystems over time"**: how much wetland, river and lake area there is, and whether it's growing or shrinking.
- **That's literally what Town Lens outputs**, e.g. "open water went from 192 km² to 199 km²."
- The UN reports it through UNEP's Freshwater Ecosystems Explorer, built on JRC Global Surface Water (optical Landsat), at national, sub-national and basin level. **Our version works through cloud, at the scale of one town, every few days.**
- We use **the same JRC dataset as our "normal water" baseline**. That's a good line for judges.

### Target 6.b: local communities taking part in water management
- This is the portal (Track 4): plain-language explanations, English/French, an ask box, and residents reporting what they see on the ground.
- Resident reports ("this road is under water", "my trap line is dry") also **check whether the radar is right**, which fixes the biggest weakness of satellite-only maps: no ground truth.

### Be honest about what it does and doesn't do
Town Lens doesn't fix the water. It **measures** the problem and **puts that information in the community's hands**. Both targets depend on exactly those two things. If a judge asks "how does this achieve the target?", that's the answer.

### Pitch lines
> **Bracebridge version:** "Floods come with cloudy skies, and cloud blinds normal satellites. Town Lens uses radar that sees through cloud to measure SDG indicator 6.6.1 for one town: where the water is, what changed, and which roads are cut off. Then it posts that to the town's own portal in plain English and French."

> **Atchafalaya version:** "The UN tracks wetland health with satellite photos, but photos can't see through clouds, and the places that flood are the cloudiest. We use radar to measure SDG indicator 6.6.1 for a single town, every 12 days, and give that town a website where residents can see it, understand it and report what they see."

---

## 4. Picking the place

`PLAN.md` picks **Bracebridge** (Hwy 11 chain, 2019 Muskoka River flood). Before that plan existed, the satellite idea was built around **Louisiana's Atchafalaya Basin**. Here's the trade-off for the satellite part only.

| | **Bracebridge, ON** (PLAN.md) | **Butte La Rose / Henderson, LA** (Atchafalaya Basin) |
|---|---|---|
| Story | Spring 2019 Muskoka River flood, state of emergency | Wild crawfish need the swamp flooded each spring; drought wrecked the 2023 season |
| Fits Track 4 plan | ✅ Already built around it (Hwy 11, network map, drive mode) | ❌ Would mean redoing the town research |
| Fits Track 1 (SDG 6) | ⚠️ Workable, not perfect. A flood reads as a disaster story, and the disaster targets (SDG 11.5, 13.1) aren't eligible. Lead with **water extent change (6.6.1)** and **community participation (6.b)**, not with "disaster." | ✅ Very strong. The whole problem is wetland water extent (6.6) |
| Radar data | Sentinel-1 in Earth Engine, 2019 dates (confirm them) | Sentinel-1 in Earth Engine. SAR-Pulse's already-processed NISAR data was made before kickoff, so it probably can't be reused; check the rules |
| Under-tree problem | Muskoka is heavily forested, so expect missed flooded forest | Forested swamp; same problem, worse |

**Suggestion:** keep Bracebridge, since the rest of the plan depends on it, and use the 6.6.1 + 6.b framing above. If the team decides Track 1 matters more than the Hwy 11 features, the Atchafalaya story is the stronger SDG case.

**Atchafalaya facts, if you use them:** the basin historically supplied about 90% of Louisiana's wild-caught crawfish ([LSU, 2024](https://repository.lsu.edu/oceanography_coastal_pubs/1056)). Officials judge the whole swamp by one river gauge at Butte La Rose ([LA DNR](https://www.denr.louisiana.gov/news/water-flow-may-be-raised-for-crawfish-crop), [KPEL](https://kpel965.com/louisiana-governor-jindal-asks-army-corps-to-increase-water-flow-into-atchafalaya)). Low water strands the fishing areas ([KLFY](https://www.yahoo.com/news/crawfish-season-going-atchafalaya-basin-001530707.html), [National Fisherman](https://www.nationalfisherman.com/gulf-south-atlantic/louisiana-crawfish-may-be-headed-for-worst-season-ever)); too much water also hurts ([WBRZ](https://www.wbrz.com/news/crawfish-could-be-in-short-supply-for-businesses-relying-on-atchafalaya-basin)). Louisiana has asked the Army Corps to send more water into the basin to save crawfish season, which is a real example of data leading to action.

---

## 5. The data steps (Earth Engine, Saturday)

This is the same idea as `PLAN.md`'s Town Lens steps, with the extra pieces the features below need.

1. **Before and after radar:** Sentinel-1 GRD, VV, one pass direction, the town's bounding box. Make a "before" picture (early April 2019) and an "after" (the flood peak).
2. **Smooth the speckle** (a small median or Lee-style filter).
3. **Find what got darker:** after minus before. Big drops are candidate new water.
4. **Apply the water cutoff:** the after-picture also has to be dark enough to be water.
5. **Remove normal water:** mask out river and lake pixels that JRC Global Surface Water says are almost always wet. What's left is **flood** water.
6. **Remove tiny blobs** (noise smaller than about a hectare).
7. **Count it:** flooded area in km².
8. **Export for the website:**
   - Before, after and flood-mask images as PNGs (already in `PLAN.md`, via `getThumbURL`).
   - **New:** a small "values" image where each pixel's colour stores the dB and the flood class. The hover card reads this (see feature 2).
   - **New:** the flood mask as polygons (GeoJSON) for checking roads (see feature 3).
9. **Find one cloudy optical photo:** a Sentinel-2 image near the flood date that is mostly cloud. The lens needs it. Copernicus Browser is the quickest way to find one.

**A good reference:** UN-SPIDER's *Recommended Practice: Flood Mapping and Damage Assessment Using Sentinel-1 SAR Data in Google Earth Engine* walks through this exact before/after method ([overview](https://www.un-spider.org/advisory-support/recommended-practices/recommended-practice-google-earth-engine-flood-mapping), [step by step](https://un-spider.org/advisory-support/recommended-practices/recommended-practice-google-earth-engine-flood-mapping/step-by-step)). If you adapt its script, check the rules on public code and credit it.

**Lessons from SAR-Pulse (ideas only, not code):** every result had a confidence level, it was checked against a second source, and its limits were stated on the page. Do the same here. Don't copy SAR-Pulse's code or its processed NISAR files unless the rules say you can: both were made before kickoff.

---

## 6. The features (ideas borrowed from Pathfinder)

[Pathfinder](https://pathfinder-sigma-six.vercel.app/) is a lung-biopsy planner. Almost every one of its features has a satellite version: **the body becomes the town, the needle becomes a route, and "risk of a collapsed lung" becomes "is there water here?"**

### 1. The cutaway window → an x-ray lens that sees under the clouds ⭐ build first
- **Pathfinder:** a hole cut in the skin shows the organs underneath.
- **Town Lens:** the **cloudy photo** is the "skin." A circle that follows the mouse (or your finger) cuts through it to show the **radar flood map** underneath. It's "see under the clouds" in one gesture.
- **Build it:** stack the cloudy photo on top of the radar picture (as MapLibre image layers, or plain images). Clip the top one to a circle around the cursor with CSS `clip-path` and move it on mousemove. About an hour. It can sit next to the before/after slider that `PLAN.md` already has.

### 2. Hover-to-aim risk → a live "water here?" card ⭐
- **Pathfinder:** hovering shows "33% pneumothorax · High" with the reasons listed (vessel crossed, depth +59 pts, lung crossed +27 pts).
- **Town Lens:** hovering shows **"Flooded on May 2: Yes · High confidence"** with reasons:
  - radar got 6 dB darker
  - dark enough to be water
  - not normal river water (JRC baseline)
  - under trees, so harder to see (lowers confidence)
- **Confidence, simply:** **High** if the pixel is well past both cutoffs; **Low** if it's close to a cutoff, under trees, or in town (buildings confuse radar).
- **Build it:** draw the exported "values" PNG onto a hidden canvas once. On mousemove, convert the mouse position to a pixel and read its colour with `getImageData`. No server round trip, so it's instant.

### 3. "Find safest path" → flooded roads and a safe route ⭐
- **Pathfinder:** one click ranks every needle route and lists what it **avoids** ("ribs block 27% of approaches") and what's **unavoidable**. An "entry map" paints the safe spots on the skin.
- **Town Lens (Bracebridge):**
  - **Must:** overlay OSM roads on the flood polygons. Overpass, which the plan already uses for places, can return roads too. Every road segment that crosses flood water turns red. List them: "Under water: 3 road segments." The list can post straight to the hazard board.
  - **Stretch:** "Find a dry route" from A to B (e.g. home → hospital) that avoids the red segments. Explain it in Pathfinder's format: *"Avoids: two flooded segments near the river. Unavoidable: none."*
- **Town Lens (Atchafalaya version):** the reverse. A **wet** boat route from the town's landing to a fishing area through confident water. The same calculation gives a **"reachable by water"** map, which is the entry-map equivalent.
- **Always label it "Planning aid only"**, like Pathfinder does. Radar shows where water is, not how deep. Don't tell anyone a road is safe to drive.

### 4. The live CT slice → a profile strip along the route
- **Pathfinder:** an inset shows the scan along the needle, with the distance marked.
- **Town Lens:** a strip under the map, with distance along the chosen road or route across and radar brightness up. Flooded stretches are shaded and labelled ("under water at 1.2–1.5 km").
- **Time version (stretch):** water yes/no at one spot for every pass in the season. That means processing many more dates, so leave it for last.

### 5. Doctor plan + patient explanation → town office report + residents' version
- **Pathfinder:** a detailed procedure plan, and a separate patient explanation with a **language picker** and an **"Ask a question"** box.
- **Town Lens:**
  - **"For the town office":** dates, satellite, method, km², confidence, limits.
  - **"For residents":** two or three plain sentences, in **English / French** (Bracebridge) or **English / French / Spanish** (Louisiana), plus an ask box.
- **Build it:** Gemini (already in the plan) gets **only the numbers** as JSON (dates, area, flooded roads, confidence) and is told: "Use only these numbers. If asked about water depth or safety, say we don't know." Show "Writing…" while it streams, like Pathfinder.

### 6. Building the body layer by layer → a step-by-step pipeline
- **Pathfinder:** the 3D model builds up in seven steps (I Body → VII Emphysema), with **"0 / 7 confirmed"** as you approve each one.
- **Town Lens:** **I** Map → **II** Radar before → **III** Radar after → **IV** What got darker → **V** Water cutoff → **VI** Remove normal river water → **VII** What it means (roads, buildings). Each step shows its own small legend.
- **Why:** it explains the whole method to judges with no slides. It can *be* demo step 8 in `idea1-1.md`.

### 7. Smaller things worth borrowing
- **Scan details card → "the radar pass" card:** satellite, band, polarization, pixel size (10 m), date, pass direction.
- **CT display presets ("Lung / Soft tissue") → brightness presets:** "Open water" (makes dark water pop) and "Forest" (makes bright flooded forest pop).
- **Dot-grid stat (Pathfinder's "1 in 5" drawn as dots) →** "each dot = 1 hectare flooded."
- **Dithered 3D hero →** the flood pixels as a dot field that shifts from the before map to the after map as you scroll. Don't use real 3D terrain: towns on rivers are mostly flat, so it looks like nothing. `PLAN.md` Part 2.5 puts the status strip first on town portals, so only use this on the network homepage or the Devpost video, if at all.

**Fitting `PLAN.md` Part 2.5 (site design):** draw water in **blues**, never red or amber, because those are the fixed hazard colours across every town. Keep the lens and hover card in the civic light theme (high contrast, readable on a phone in sunlight), not Pathfinder's black look. Town Lens results can become a **"Water levels" board**, which Part 2.5 already suggests for lake towns.

### 8. Skip
- **Head and hand tracking** (Pathfinder's webcam tricks). A fun demo trick, but residents on phones won't use it, and it eats hours.

---

## 7. Build order and cut list

This fits the Saturday 12:00–5:00 Town Lens slot in `PLAN.md`.

| Order | What | Rough time | If behind |
|---|---|---|---|
| 1 | Earth Engine steps 1–9 → PNGs, values image, flood GeoJSON, km² | 2–3 h | Fall back to a Copernicus Browser image pair (already in `PLAN.md`) |
| 2 | Before/after slider + **x-ray lens** | 1 h | Keep the slider only |
| 3 | **Hover card** with confidence and reasons | 1–2 h | Show it on click instead of hover |
| 4 | **Flooded roads** in red + list → "Publish to hazard board" | 1–2 h | List only, no map highlight |
| 5 | Gemini **town office / residents** text, EN/FR | 1 h | One English summary (already planned) |
| 6 | **I–VII step-by-step** view | 1–2 h | Cut |
| 7 | Safe route, profile strip, dot grid, presets, hero | — | Cut |

**At the 4:00 PM cut check:** if steps 1–2 aren't done, use the static image pair and keep only the slider + Gemini summary.

---

## 8. Limits to say out loud (judges will ask)

- **No depth.** Radar shows where water is, not how deep. Everything is a **planning aid**, not "safe to drive."
- **Trees hide water.** C-band radar misses some flooded forest, and Muskoka is mostly forest. Show those areas as **low confidence**, not as dry.
- **Towns confuse radar.** Buildings create bright reflections, so in-town flooding is harder to map.
- **Gaps between passes.** The satellite passes every few days to 12 days, so it can miss the exact peak of a flood.
- **It's a replay.** For the demo, the 2019 flood is past data. Say so, like `PLAN.md` already says for hazards.
- **Ground truth.** Without reports from people on the ground, "flooded" is the satellite's best guess. That's why resident reports matter (6.b).

---

## 9. Tonight (no code)

- [ ] Earth Engine registration submitted (already in `PLAN.md`; it can take days)
- [ ] Confirm the 2019 flood dates from news articles
- [ ] In Copernicus Browser, check that **Sentinel-1** has passes over Bracebridge before and during the flood
- [ ] Find **one cloudy Sentinel-2 photo** near the flood date for the lens, and one clear photo to compare against if you can
- [ ] Bookmark the UN-SPIDER flood mapping practice and read it once
- [ ] Decide: Bracebridge framing for Track 1, or switch the satellite story to the Atchafalaya
- [ ] Sketch the lens, hover card and I–VII screens on paper

---

## Sources

- Pathfinder (design reference): https://pathfinder-sigma-six.vercel.app/
- SAR-Pulse (the earlier NASA Space Apps project): https://nasa-spaceapps-2026.vercel.app/
- UNEP, SDG indicator 6.6.1: https://sdgs.unep.org/indicator661
- UN-Water, *Progress on Water-related Ecosystems* (6.6.1 report, 2024): https://www.unwater.org/sites/default/files/2024-08/SDG6_Indicator_Report_661_Progress-on-Water-related-Ecosystems_2024_EN.pdf
- UN-SPIDER, Sentinel-1 flood mapping in Google Earth Engine: https://www.un-spider.org/advisory-support/recommended-practices/recommended-practice-google-earth-engine-flood-mapping
- Atchafalaya crawfish: [LSU 2024](https://repository.lsu.edu/oceanography_coastal_pubs/1056) · [LA DNR](https://www.denr.louisiana.gov/news/water-flow-may-be-raised-for-crawfish-crop) · [KPEL](https://kpel965.com/louisiana-governor-jindal-asks-army-corps-to-increase-water-flow-into-atchafalaya) · [KLFY](https://www.yahoo.com/news/crawfish-season-going-atchafalaya-basin-001530707.html) · [National Fisherman](https://www.nationalfisherman.com/gulf-south-atlantic/louisiana-crawfish-may-be-headed-for-worst-season-ever) · [WBRZ](https://www.wbrz.com/news/crawfish-could-be-in-short-supply-for-businesses-relying-on-atchafalaya-basin)

