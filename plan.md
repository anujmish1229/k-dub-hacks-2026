# Town Lens: The App

*K-Dub Hacks 2026 · Track 1: UN Sustainable Development Goal (First Sons Solutions)*
*This file describes what the app is and how it works. It does not cover the build pipeline or the timeline. Older notes are in `townboard-track4-plan.md` (the Track 4 portal idea) and `town-lens-sentinel1-notes.md` (the first Sentinel-1 / Bracebridge version of Town Lens).*

---

## In one sentence

Town Lens uses **NISAR's L-band radar**, which sees through cloud and under forest, to show a swamp town **where the water is, what changed since the last pass, and what that means for getting around and making a living**. It explains this in plain English, French and Spanish, and lets residents report what they see on the ground.

---

## The problem

**Place:** the **Atchafalaya Basin, Louisiana**, focused on **Butte La Rose and Henderson** (St. Martin Parish).

- The basin is the largest river swamp in the US. Historically it has supplied about **90% of Louisiana's wild-caught crawfish** ([LSU, 2024](https://repository.lsu.edu/oceanography_coastal_pubs/1056)).
- Crawfishers need the swamp flooded in spring, but **not too much and not too little**. Low water strands fishing areas ([KLFY](https://www.yahoo.com/news/crawfish-season-going-atchafalaya-basin-001530707.html), [National Fisherman](https://www.nationalfisherman.com/gulf-south-atlantic/louisiana-crawfish-may-be-headed-for-worst-season-ever)), and too much water also hurts ([WBRZ](https://www.wbrz.com/news/crawfish-could-be-in-short-supply-for-businesses-relying-on-atchafalaya-basin)). The 2023 drought wrecked the season.
- Officials judge the whole swamp by **one river gauge at Butte La Rose** ([LA DNR](https://www.denr.louisiana.gov/news/water-flow-may-be-raised-for-crawfish-crop), [KPEL](https://kpel965.com/louisiana-governor-jindal-asks-army-corps-to-increase-water-flow-into-atchafalaya)). A single point can't show which parts of the swamp are wet and which are dry.
- **Satellites mostly can't help today.** Optical satellites can't see through cloud, and floods come with cloud. Short-wavelength radar (Sentinel-1, C-band) bounces off the cypress and tupelo canopy and misses water under the trees, which is exactly where the crawfish are.
- Official water reporting (UN indicator 6.6.1) is done at country or basin level, often once a year. **Nobody makes it for one town, every 12 days.**

## The SDG fit

| Target | How Town Lens serves it |
|---|---|
| **6.6** Protect and restore water-related ecosystems (wetlands, rivers, lakes) | Measures **indicator 6.6.1, "change in the extent of water-related ecosystems over time"**, for one swamp, every NISAR pass, under the canopy. |
| **6.b** Support local communities taking part in water management | Plain-language results in the community's languages, an ask box, alerts, and **resident reports** that check the satellite against what people see. |

**What we say if asked "does this achieve the target?":** Town Lens doesn't change how much water there is. It **measures** wetland water extent at a scale and frequency nobody else does, and **puts that information in the community's hands**. Both targets depend on exactly those two things.

---

## Who uses it

| User | What they want | Where they go in the app |
|---|---|---|
| **Crawfisher / boat user** | "Is my area wet enough? Can I reach it by boat from the landing?" | Basin map, "Reachable by water", hover card, alerts |
| **Resident** | "Is my road under water? What changed this week?" | Town page, Water levels board, flooded roads, alerts |
| **Parish / town office** | Numbers they can cite: area, dates, method, confidence | "For the town office" report |
| **Anyone on the ground** | Tell someone what they're seeing | "Report what you see" |

---

## How it works (plain words)

1. **A radar pass.** NISAR passes over the basin about every 12 days. It shines its own microwave beam and measures the echo, so it works at night and through cloud. Its **L-band** wave (about 24 cm) passes partly through leaves.
2. **Find the water.** Open water looks **dark** (it reflects the beam away). Flooded forest looks **bright** (the beam bounces off the water and then a tree trunk, straight back). Town Lens maps both.
3. **Separate normal water from new water.** River channels and lakes that are almost always wet (from the JRC Global Surface Water map, the same dataset behind UN 6.6.1 reporting) are labeled "normal water". Hillslopes where water can't pool are removed using terrain data (HAND).
4. **Compare passes.** Land that turned wet means **it flooded**. Water that turned to land means **it drained**. Town Lens counts both in km².
5. **Check against a second source.** Every water map is scored against NASA's independent **OPERA** water maps (built from Sentinel-1 and from Landsat/Sentinel-2 optical data). The score is shown in the app, e.g. "agrees with NASA OPERA: F1 0.90".
6. **Explain it.** An AI writer gets **only the numbers** (dates, areas, flooded roads, confidence, scores) and writes the town office report and the residents' version. It is told never to guess depth or say a place is "safe".
7. **Publish it.** Results go to the town's **Water levels** board, and an alert goes out when a pass shows real change.
8. **Close the loop.** Residents report what they see ("this road is under water", "my spot is dry"). Reports show on the map next to the radar result and are counted as agreeing or disagreeing.

---

## Screens and features

### 1. Basin view: the x-ray lens ⭐
- The map opens on a **cloudy optical photo** of the basin near the latest pass: what a normal satellite sees.
- A circle that follows your mouse or finger **cuts through the cloud** to show the radar water map underneath. This is the "see under the clouds" moment in one gesture.
- Next to it is a **before/after slider** between two passes.
- A pass picker chooses which two passes to compare (the latest pass vs the previous one by default).

### 2. Hover card: "water here?" ⭐
Point at any spot to get:
> **Water on Nov 9: Yes, flooded forest · High confidence**
> - Radar echo got 5 dB brighter (water under trees)
> - Not normal river water (JRC baseline)
> - OPERA agrees at this spot
> - Under heavy canopy (counts against confidence)

**Confidence rules, simply:**
- **High:** well past the water cutoff, and the second source agrees.
- **Medium:** past the cutoff, but no second source covers this spot.
- **Low:** close to the cutoff, in town (buildings confuse radar), or the second source disagrees.

### 3. Getting around ⭐
- **Reachable by water:** pick a boat landing and see which parts of the basin you can reach through confident water. You can also draw a route from the landing to a fishing area and get *"Route stays in confident water for 6.2 of 6.8 km. Uncertain stretch: 0.6 km near the canal."*
- **Flooded roads:** OpenStreetMap roads that cross new flood water turn red, with a list ("Under water: 3 road segments") that can be posted to the town board.
- **A profile strip** under the map (stretch goal): distance along the route across, water yes/no or radar brightness up.
- Always labeled **"Planning aid only. Radar shows where water is, not how deep."**

### 4. "How we know": a step-by-step walkthrough
Seven steps, each with its own small legend, that build the result in front of you:
**I** Map → **II** Radar, earlier pass → **III** Radar, later pass → **IV** What changed → **V** Water cutoff → **VI** Remove normal water → **VII** What it means (roads, landings, fishing areas).
This explains the whole method to judges and residents with no slides.

### 5. Two reports from one result
- **For the town office:** dates, satellite, band, method, km² flooded and drained, confidence breakdown, validation scores, limits. Can be printed or downloaded.
- **For residents:** two or three plain sentences, in **English / French / Spanish**, e.g. *"Since Oct 28 the swamp east of Butte La Rose got wetter: about 14 km² more water, mostly under the trees. The landing at Bayou ___ is reachable by boat."*
- An **ask box** under both ("Is the north side wetter than last month?") that only answers from the measured numbers.

### 6. The town page
A simple page for Butte La Rose / Henderson, one tap from the map:
- **Status strip first:** "🟢 Water normal for late November" / "🟡 Swamp drier than usual" / "🟠 Roads flooded near the river".
- **Water levels board:** the latest numbers in plain words, the date of the next expected pass, and the change since the last one.
- **Alerts:** subscribe to push notifications for real changes ("New pass: 3 road segments under water").
- **Recent resident reports.**

### 7. Report what you see
- Drop a pin, pick **Wet / Dry / Road flooded**, and optionally add a photo and note.
- Reports appear on the map. When a report falls inside a radar result, the app marks it as **agrees** or **disagrees**. The running count ("12 of 14 reports agree with the radar") is shown on the town page.
- This is the ground truth that satellite-only maps don't have, and it's the SDG 6.b story.

### 8. Smaller details
- **"The radar pass" card:** satellite, band, polarization, pixel size, date, direction of the pass.
- **Brightness presets:** "Open water" (makes dark water stand out) and "Forest" (makes bright flooded forest stand out).
- **Dot grid stat:** "each dot = 1 hectare that flooded".

---

## Design rules

- **Civic, not flashy:** light theme by default, high contrast (WCAG AA), large type, readable on a phone in sunlight. Model it on public-service sites, not dark SaaS dashboards.
- **Water is always blue.** Red and amber are reserved for hazards (flooded roads, alerts), so people learn the colours once.
- **Limits sit next to the result**, not behind a link.
- **Every number traces to real observations.** No made-up or placeholder data on any screen. If a pass is missing, show an honest empty state.

---

## Limits we say out loud

- **No depth.** Radar shows whether water is there, not how deep. Everything is a planning aid.
- **Gaps between passes.** About 12 days apart, so the exact peak can be missed.
- **Towns confuse radar.** Buildings cause bright echoes, so in-town results are low confidence.
- **The second source isn't ground truth.** OPERA is another satellite product. That's why resident reports matter.
- **Land cover and population layers are models**, not surveys. They give context, not a measure of harm.

---

## Scope

**Must have:** x-ray lens + before/after slider, hover card with confidence, flooded roads / reachable-by-water, town office + residents' text (at least English), town page with the Water levels board, limits panel, validation score.

**Should have:** French and Spanish, push alerts, resident reports, "How we know" walkthrough, ask box.

**Nice to have:** route drawing with the profile strip, brightness presets, dot grid, more passes as a time strip.

**Out:** head and hand tracking, 3D terrain, the Hwy 11 network and drive mode from the Track 4 idea.

---

## The demo story (about 3 minutes)

1. **Problem:** "One gauge for the whole swamp. Clouds and trees hide it from satellites. Crawfishers find out too late." Show a cloudy optical photo of the basin.
2. **The lens:** drag the x-ray circle across the cloud, and the water appears underneath.
3. **Hover:** point at a spot under the trees: "Flooded forest · High confidence · OPERA agrees."
4. **What changed:** slide between the last two passes and give the km² that flooded or drained.
5. **Getting there:** pick a landing and show what's reachable by boat. Red roads show where it's flooded.
6. **How we know:** flip through steps I–VII quickly, ending on the validation score.
7. **For people:** the residents' version in Spanish, a phone buzzing with an alert, and a resident report agreeing with the radar.
8. **Close:** "SDG 6.6.1 for one town, every 12 days, under the trees, in the community's hands."

---

## Open questions

- [ ] Which NISAR pass pairs cover Butte La Rose / Henderson this fall? Confirm with a catalog search before committing to dates.
- [ ] Can one project be entered in more than one track? (Decides whether the town page grows toward Track 4.)
- [ ] Is mentioning SAR-Pulse as earlier inspiration (with no code reused) fine with organizers?
- [ ] Which AI credits are available at the event?
- [ ] Does the /judging rubric apply to Track 1? If so, add demo login buttons (Resident / Town office).
