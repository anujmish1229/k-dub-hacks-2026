# Town Lens: showcase guide

For the K-Dub Hacks 2026 Track 1 (UN SDG, First Sons Solutions) submission: what to highlight, the 2–3 minute video, the live demo, and answers to likely questions. Every number below comes from the project's own data or sources (`plans/plan.md`, `handoff.md`); keep it that way on stage.

---

## The one sentence

**Caño Negro, a protected wetland in northern Costa Rica, is running out of water. Locals have had to send aerial photos to the government to prove it. Town Lens gives them satellite evidence every 6 days, through clouds and under trees, in plain Spanish.**

Close with: *"SDG indicator 6.6.1, for one community, every 6 days, in their hands."*

---

## What to highlight (in this order)

### 1. A real problem, with real people and sources
- The refuge's ~800 ha lagoon nearly empties every dry season (SINAC). Landowners dig canals to drain it for pineapple and cattle; the Tribunal Ambiental investigated 19 cases (UCR Kioscos Ambientales).
- **A local association has been sending aerial photos to SINAC to show the water shrinking** (UCR Kioscos Ambientales). That's the human hook: we replace the plane.
- Clouds hide the area from normal satellites most of the year, and much of the water sits under trees and floating grass.

### 2. The exact SDG fit
- **Target 6.6 / indicator 6.6.1**, "change in the extent of water-related ecosystems over time", is literally what Town Lens measures, per radar pass.
- Supporting: **6.4** (lack of water, measured), **6.b** (community participation: Spanish-first app, alerts, field reports, a report for SINAC), **6.1** (drinking-water risk map for 261 places).
- The sponsor's example issues: **lack of water** is the core; **pollution** is covered by resident reports (and the turbidity layer if it lands in time); **overfishing** is in the story only. Don't over-claim it.

### 3. Real data, measured, and checked
- NASA-ISRO **NISAR** L-band radar: sees through cloud and partly under vegetation. **25 real passes** over Caño Negro, Jun 21 to Nov 24 2026, two tracks, about every 6 days.
- **Nov 24: 295 ha of open water plus 72 ha under vegetation, −53% against normal for November** (normal 479–684 ha). **−133 ha since Nov 12.**
- **Checked against NASA OPERA**, an independent water product: agreement F1 0.68 to 0.89 on the passes with a usable OPERA map.
- **26 monthly maps since Aug 2024**: 20–50 ha every March to May, 500–1,100 ha in wet months. The 2024–25 dry season is the drying example.
- Honest limits shown next to results: radar doesn't measure depth, "possible drainage" needs checking on the ground, the outlook is not a forecast. The drainage flags are labelled examples until the detector runs.

### 4. Built for the people who live there (the iPhone app)
- Opens on **one picture and one sentence**: *"La laguna tiene casi la mitad del agua que suele tener en noviembre. Va bajando desde el 12 de noviembre."*
- Four plain answers: can boats get through, any areas drying in an unusual way, is my well water at risk, what's next.
- **Escuchar**: reads it aloud, for people who'd rather listen.
- **Reportar**: photo + "Está seco" at the lagoon edge and the app answers "El satélite también vio esto." Community ground truth, compared with the radar at that exact spot.
- **Informe para SINAC**: a dated PDF with the numbers, limits and every field report: the evidence the association used to collect by plane.
- Home and Lock Screen widget, an alert when a new pass arrives, works offline, readable outdoors in sun and at very large text sizes.

### 5. It scales (the website)
- Eight more watched wetlands across the Americas (Great Salt Lake, Lake Titicaca, Pantanal, Atchafalaya Basin, Everglades, Paraná Delta, Palo Verde, Térraba-Sierpe), each with a sourced problem.
- **Draw any area in the Americas and measure it with NISAR in about 3–5 minutes.** Tested on Lake Okeechobee's shore (F1 0.99) and Lake Istokpoga (F1 0.98).
- Sites where the check fails show **no number** instead of a wrong one (Paraná Delta, Palo Verde, Everglades). Say this: it's a trust feature.
- **The Future:** a month-by-month projection, 1–24 months ahead, for the site or a drawn area, under conditions you pick (usual, dry or wet year; today's dryness fading or continuing; more or less water use upstream). It shows the places that could dry out first. Always say **"a projection from past patterns, not a forecast"**; the dry-year and wet-year settings are scenarios, not predictions. Don't quote a projected number as what *will* happen.
- **At risk + solutions:** zones losing water, with a first-look idea drawn on the map (re-wet by gravity from a higher river, or plug where it drains out). The site says every idea needs a site visit, a technical study and a permit; say the same.
- **Report builder:** tick what goes into the report for SINAC; the defaults (the number, the figures, limits, sources) make a complete report in one click.

### 6. It can last
- Free for communities. Paid by the programs that already have to measure this: SINAC and conservation programs, Costa Rica's payments for ecosystem services (FONAFIFO), blue-carbon and restoration projects.
- Uses only free, open data (NASA, ESA, JRC, OpenStreetMap). Disclose: app code started ~5:40 PM Friday; SAR-Pulse was inspiration only, no code reused.

---

## The video (2:30 target, 3:00 max)

Record the iPhone with QuickTime (USB) and the website with screen capture. Voice over in English; on-screen text and app in Spanish, with English subtitles where it helps.

| Time | Show | Say (roughly) |
|---|---|---|
| 0:00–0:20 | Photo of the Caño Negro lagoon, then a cloudy optical satellite image of the area | "This is Caño Negro, a protected wetland in Costa Rica. Every year it dries out, and more of it is drained for pineapple. To prove it, locals have been sending aerial photos to the government. And this is what a normal satellite sees: clouds." |
| 0:20–0:40 | Website: the lens cutting through the cloud layer, water appearing | "NASA and India's new NISAR radar sees through clouds and under trees, every 6 days. Town Lens turns every pass into a measurement." |
| 0:40–1:05 | Website: the pass (Nov 24), the layers, −53% against normal; time machine playing 2024 → 2026 | "On November 24 the lagoon had 367 hectares of water, 53% below normal for November, and we check every pass against NASA's OPERA maps. Over two years you can watch it fill and nearly empty." |
| 1:05–1:50 | iPhone: Lock Screen widget → alert → Hoy screen → tap Escuchar (2 s of Spanish) → answers | "But a number on a website doesn't reach a fisher in Caño Negro. So we built the app for them: one picture, one sentence. 'The lagoon has almost half the water it usually has in November, and it's going down.' It answers what they actually ask: can the boats get through, is my well at risk." |
| 1:50–2:10 | iPhone: Reportar → Está seco → "El satélite también vio esto" → Informe para SINAC → share sheet | "Residents report what they see, and the app checks it against the radar at that spot. One tap turns it all into a dated report for SINAC. That replaces the plane." |
| 2:10–2:30 | Website: choose a place across the Americas, draw an area, "Measure with NISAR" | "And it isn't just Caño Negro: draw any wetland in the Americas and Town Lens measures it in minutes." |
| 2:30–2:45 | Hoy screen, then the logo | "SDG 6.6.1, for one community, every 6 days, in their hands. The dry season starts in January, and Town Lens will be watching." |

Tips: cut the dead time while maps load; keep the website's technical layers to a few seconds; let the app carry the human part. Record two takes of the app section.

---

## The live demo (about 3 minutes)

**Setup:** iPhone mirrored over USB with QuickTime (not AirPlay). Website already open on the flagship (`/map/cano-negro`), not the chooser. Installed on the phone the same morning (the free install lasts 7 days). Do Not Disturb on the laptop. Location: turn on the demo location in the app (see the to-do list) so Reportar works on stage in Waterloo, and say it's simulated.

1. **Problem, 20 s.** The aerial-photos line. Show the cloudy view.
2. **Website, 45 s.** Lens through the cloud; Nov 24 pass; −53%; the OPERA check; play the time machine across the 2024–25 dry season.
3. **Phone, 60 s.** Settings > long-press "Demo tools" > simulate the Nov 24 pass, lock the phone, the alert arrives, tap it → Hoy. Read the sentence. Tap **Escuchar** for two seconds. Tap the boat answer → the route on the map.
4. **Report, 30 s.** Reportar → Está seco → "El satélite también vio esto." → Hoy → Informe para SINAC → share sheet.
5. **Scale and the future, 30 s.** Website: open the Future on Caño Negro (usual year, 6 months) and play it: "a projection from past patterns, not a forecast". Then choose a place: the watched wetlands across the Americas. Don't start a live measurement on stage (3–5 minutes); show one measured earlier under "Measured by visitors".
6. **Close, 10 s.** The 6.6.1 line.

**Backup:** the recorded video on the laptop and on the phone; screenshots of every step in a folder. If the alert doesn't arrive in 5 s, skip it and open the app.

**Optional wow, if there's a table and time:** the 3D tab in AR, drag the month slider and the lagoon fills and empties on the judges' table.

---

## Likely questions

- **"Does this actually achieve the SDG target?"** It doesn't put water back. It measures wetland loss at a scale and speed nobody else does there, and gives the community the evidence to get it protected. Target 6.6 needs both.
- **"How do you know the radar is right?"** Every pass is compared with NASA's OPERA water maps (F1 0.68–0.89 here), and where the check fails we show no number at all.
- **"Can radar see depth or pollution?"** No, and the app says so on every screen. Pollution comes from resident reports (and, if built, a turbidity signal on clear days).
- **"Why would a resident use this?"** It answers their questions in plain Spanish, reads aloud, works offline, and turns what they see into evidence SINAC accepts.
- **"Are the drainage flags real?"** *(If the detector isn't done:)* They're labelled examples of how the notice will look; the detector is the next step. *(If it is:)* They're areas usually wet but dry for several passes, always marked "needs checking on the ground", never naming anyone.
- **"Can you predict the dry season?"** No one can forecast rainfall a year out. The Future projects from the past two years of monthly maps under conditions you choose, and the band widens every month for that reason.
- **"Who would build the solutions?"** Nobody on our say-so. They're first looks from the data, to start a conversation with SINAC; a site visit, a hydrologist and a permit decide.
- **"What happens after the hackathon?"** Free for communities; paid by conservation and restoration programs that must measure this anyway. Next: real push alerts, shared field reports, more communities.
- **"What did you build vs. use?"** Open NASA/ESA/JRC data; our pipeline, classifier, checks, website and iPhone app. Built from Friday evening.

---

## Before presenting: checklist

- [ ] App re-installed on the iPhone Sunday morning; trusted; demo location on; alert tested once.
- [ ] Website open on `/map/cano-negro`; the AI keys and `serve.py` running if the "measure" step is shown.
- [ ] One area measured in advance under "Measured by visitors".
- [ ] Video exported (under 3:00), captions checked, uploaded to the participant portal.
- [ ] Every number on the slides matches this file; nothing says "deep", "safe" or names a landowner.
- [ ] Disclosure line in the submission: code started ~5:40 PM Friday; SAR-Pulse inspiration only.
