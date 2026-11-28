# Town Lens: Caño Negro

*K-Dub Hacks 2026 · Track 1: UN Sustainable Development Goal (First Sons Solutions)*
*This file describes what the app is, why it matters and how it works. It does not cover the build pipeline or the timeline.*
*Older notes: `town-lens-atchafalaya-plan.md` (the Louisiana version), `town-lens-sentinel1-notes.md` (the first Sentinel-1 / Bracebridge version), `townboard-track4-plan.md` (the Track 4 portal idea).*

---

## In one sentence

**Caño Negro is running out of water. Its wetland is being drained for pineapple and cattle, and locals have to send aerial photos to the government to prove it. Town Lens gives them satellite evidence every 6 days, through clouds and under trees, in Spanish.**

*The track sponsor named three example issues: **lack of water**, **pollution of water bodies** and **overfishing**. Town Lens is built around the first, covers the second with a smaller feature, and touches the third in the story only.*

## The pitch (for judges)

> "Caño Negro is running out of water. It's a protected wetland in northern Costa Rica, and the town lives on it: fishing and boat tours on the Río Frío. Every year it dries out, and every year more of it is drained for farms. People there have literally been sending aerial photos to the government to show the water shrinking. Clouds hide it from normal satellites most of the year.
>
> Town Lens uses NASA's new NISAR radar, which sees through cloud and under trees, to show how much water is left compared to normal, flag areas that look drained, warn about fire risk when the wetland dries, and turn it into a one-page report in Spanish the community can send to the authorities. And where the wetland is drained for pineapple, the runoff goes into what's left, so on clear days it also flags murky water, and residents can report pollution."
>
> The UN measures SDG target 6.6, protecting wetlands, by tracking how much wetland water there is. That's exactly what we measure, for one town."

Judges don't need to hear "L-band", "GCOV" or "OPERA" until they ask how it works.

---

## 1. The problem (researched)

**Place:** the **Caño Negro National Wildlife Refuge** and the town of **Caño Negro** (Los Chiles canton, Alajuela, northern Costa Rica). It's a protected area managed by **SINAC** and a **Ramsar** wetland of international importance.

| Fact | Source |
|---|---|
| The main lagoon is about **800 ha and 3 m deep**, and **almost all its water evaporates in the dry season**. | [SINAC](https://www.sinac.go.cr/ES/atc/cn/Paginas/default.aspx) |
| In the dry season (**January to April**) the lake breaks into small, separate lagoons, with Laguna San Sebastián the largest. | [Ramsar information sheet](https://rsistest.ramsar.org/RISapp/files/RISrep/CR541RISformer1992_EN.pdf) |
| Landowners dig **canals and dikes** to drain the wetland into the Río Frío for crops and cattle. Land that used to hold water through the dry season has become arid. | [Tico Times, 2004](https://ticotimes.net/2004/03/05/northern-wetlands-vanishing) |
| The Tribunal Ambiental Administrativo investigated **19 cases** in and around the wetland and named **pineapple** the biggest threat. | [UCR Kioscos Ambientales](https://kioscosambientales.ucr.ac.cr/noticias/noticias-ambientales/863-pineras-amenazan-existencia-del-humedal-de-cano-negro.html) |
| "Where you see pineapple, the wetland was drained first and canals were dug." Burned area in the wetland rose from 2007 to 2016, linked to drainage. | [Mongabay Latam / Agencia Ocote, 2021](https://www.agenciaocote.com/blog/2021/05/14/pinas-en-la-mira-el-monocultivo-que-se-colo-dentro-de-las-areas-protegidas-de-costa-rica/) |
| **A local association presented aerial images showing the water surface shrinking year after year, and sent them to SINAC.** | [UCR Kioscos Ambientales](http://www.kioscosambientales.ucr.ac.cr/index.php?Itemid=60&catid=40%3Anoticias-ambientales&id=1078%3Aexpertos-revelan-peligros-y-destruccion-en-humedal-cano-negro&option=com_content&view=article) |
| In an El Niño year the lagoons dropped faster, and SINAC warned of wetland fires of **50–200 ha**. *(Confirm the article's date.)* | [Diario Extra](https://www.diarioextra.com/noticia/fenomeno-de-el-nino-eleva-amenazas-de-incendios-forestales-en-humedales-de-cano-negro/) |
| The town's economy is **community-run tourism**: Río Frío boat tours, bird watching, sport and traditional fishing led by local fishers. | [Delfino.cr, 2025](https://delfino.cr/2025/02/descubra-cano-negro-un-destino-de-turismo-sostenible-impulsado-por-su-comunidad), [SINAC tourism diagnostic](https://www.sinac.go.cr/ES/transprncia/Planificacin%20y%20Gestin%20BID/Gesti%C3%B3n%20Sostenible%20del%20Turismo%20Sector%20Privado/Zona%20de%20Influencia%20RNVSM%20Ca%C3%B1o%20Negro/ANALISIS%20RNVSM%20CA%C3%91O%20NEGRO%20%20Y%20COMUNIDADES%20DE%20INFLUENCIA%20FINAL.pdf) |
| The lagoon is also being invaded by **gamalote** (*Paspalum repens*), a floating grass. A 5 ha restoration started in 2022. | [La República, 2022](https://www.larepublica.net/noticia/inicia-recuperacion-de-humedal-del-refugio-nacional-de-vida-silvestre-cano-negro) |

**Why satellites haven't solved this already:**
- Northern Costa Rica is **cloudy most of the year**, so optical satellites (photos) often can't see the ground.
- Much of the wetland's water sits **under trees and floating grass**, which hides it from photos and from short-wavelength radar.
- **We found no operational satellite-radar wetland monitoring at SINAC.** Monitoring is mostly field work and inventories.

### The chain, in plain words
1. The wetland shrinks (natural drying plus drainage for farms), and farm runoff pollutes the water that's left.
2. The town loses its fishing, tours and wildlife, and dried wetland burns. As the lagoon breaks into small pools, fish crowd into what's left and become easy to overfish.
3. Proving it to the authorities takes evidence, and today that means aerial photos sent by volunteers.
4. **Town Lens gives them that evidence automatically, every 6 days, in Spanish.**

---

## 2. The SDG fit

| Target | How Town Lens serves it |
|---|---|
| **6.6** Protect and restore water-related ecosystems (wetlands, rivers, lakes) | Measures **indicator 6.6.1, "change in the extent of water-related ecosystems over time"**, for one protected wetland, every few days, including under vegetation. Flags possible drainage so it can be stopped. |
| **6.4** Address water scarcity | "Lack of water", measured: how much water is left vs normal, every pass. |
| **6.3** Improve water quality by reducing pollution | Smaller feature: a turbidity signal on clear days plus resident pollution reports, shown next to possible-drainage flags. |
| **6.b** Support local communities taking part in water management | Spanish-first results, alerts, resident reports, and a ready-to-send evidence report. The community stops having to hire planes to be heard. |

**Overfishing** is mentioned in the story (fish crowd into the last pools in the dry season, and Town Lens shows where those pools are) but isn't a feature. SDG 14.4 covers marine fisheries, and Caño Negro is inland, so we don't claim it. *We haven't confirmed whether dry-season fishing bans apply there; don't state one without a source.*

**If asked "does this achieve the target?":** Town Lens doesn't put water back. It **measures** wetland loss at a scale and speed nobody else does, and gives the community **the evidence to get it protected**. Target 6.6 depends on both.

---

## 3. Who else is doing this

| Who | What they do | Why we're different |
|---|---|---|
| **Global Wetland Watch** (DHI + UNEP, funded by Google.org) | Global wetland maps to help countries report SDG 6.6.1 | National reporting. Not a town tool, no alerts, not for residents. |
| **SEI WetSAT-ML** (Stockholm Environment Institute, Latin America) | Free, open-source Sentinel-1 wetland flooding maps, tested in Colombia | For researchers, C-band, not in Costa Rica. We cite it as related work. |
| **NASA OPERA DSWx** | Free near-global surface-water maps every few days | We use it as our **second source and history**, not a competitor. |
| **ICEYE, Floodbase** | Commercial flood data for insurers and governments | Flood disasters, not wetland health. |
| **Academic L-band study of Palo Verde** | Reported 86.6% accuracy mapping a Costa Rican Ramsar wetland | Shows the method works here, but it's research, not a service. |
| **SINAC** | National wetland inventory (2018), field monitoring | No operational satellite-radar monitoring found. |

**Our gap:** a town-scale, Spanish-first wetland monitor with alerts and evidence reports, using **NISAR's L-band radar** (launched 2025), which sees under trees and floating vegetation better than Sentinel-1.

---

## 4. Who uses it

| User | What they want | Where they go |
|---|---|---|
| **Community association / residents** | "Is the wetland shrinking faster than normal? Is someone draining it?" | Drying watch, possible drainage, evidence report |
| **Boat guides and fishers** | "Which lagoons and channels can I still reach from the dock?" | Boat access map, hover card |
| **SINAC rangers (Área de Conservación Arenal Huetar Norte)** | Dated, sourced numbers and locations to act on | Town office report, evidence report |
| **Everyone in town** | "Is there a fire risk?" | Status strip, alerts |

---

## 5. How it works (plain words)

1. **A radar pass.** NISAR passes over Caño Negro on **two tracks** (one in the morning, one at night), each every 12 days, so **about every 6 days**. It sends its own microwave beam, so it works through cloud and at night. Its long **L-band** wave (about 24 cm) passes partly through leaves and grass.
2. **Find the water.** Open water looks **dark** on radar (it reflects the beam away). Flooded forest and flooded grass look **bright** (the beam bounces off the water and then a trunk or stem, straight back). Town Lens maps both.
3. **Know what's normal.** NASA's **OPERA** water maps go back to **2023**, including the **2024 El Niño dry season**. From them, Town Lens builds "normal water for this month" for every spot. The long-term **JRC Global Surface Water** map adds the decades-long picture.
4. **Compare.** Each new pass is compared with normal and with the previous pass: **how much water is left, what changed, where it's drier than it should be.**
5. **Check against a second source.** Every water map is scored against OPERA's independent water maps from the same week, e.g. "agrees with NASA OPERA: F1 0.88". The score is shown in the app.
6. **Explain it.** An AI writer gets **only the numbers** (dates, areas, changes, flagged areas, confidence, scores) and writes the residents' version and the official report, **Spanish first**. It is told never to guess depth, never to say who caused a change, and never to call anything "safe".
7. **Alert.** When a pass shows real change (much drier than normal, a new possible drainage area, fire risk), subscribers get a push notification.
8. **Close the loop.** Guides, fishers and residents report what they see ("este caño está seco", "hay un canal nuevo aquí"). Reports are shown next to the radar result and counted as agreeing or disagreeing.

---

## 6. Screens and features

### 6.1 Lagoon view: the x-ray lens ⭐
- Opens on a **cloudy optical photo** of the refuge near the latest pass: what a normal satellite sees.
- A circle that follows your mouse or finger **cuts through the cloud** to show the radar water map underneath.
- A **before/after slider** between two passes (default: the latest pass vs the previous one on the same track).
- A **pass picker** lists the real NISAR passes (e.g. Oct 31, Nov 12 and Nov 24 on the morning track; Oct 24, Nov 5 and Nov 17 on the night track).

### 6.2 Hover card: "¿Hay agua aquí?" ⭐
> **Nov 24: Agua bajo vegetación · Confianza alta**
> - Radar echo got brighter (water under grass or trees)
> - Normally wet in November (OPERA 2023–2025)
> - NASA OPERA agrees this week
> - Under dense vegetation (counts against confidence)

**Confidence rules:**
- **High:** well past the water cutoff, and the second source agrees.
- **Medium:** past the cutoff, no second source this week.
- **Low:** close to the cutoff, near buildings, or the second source disagrees.

### 6.3 Drying watch ⭐
- A map of **wetter / normal / drier than usual for this month**, in shades of blue and brown (never red).
- A headline number: *"Caño Negro tiene un 18% menos de agua de lo normal para noviembre"* (Caño Negro has 18% less water than normal for November).
- A small chart of water area by pass, with the normal range shaded behind it.

### 6.4 Possible drainage ⭐
- Flags areas that are **normally wet in this season but have stayed dry pass after pass**, especially next to farmland (from the ESA WorldCover land cover map) or along straight lines (possible canals).
- Each flag shows dates, area in hectares and the passes that support it.
- **Always labeled "Posible drenaje, requiere verificación en campo"** (possible drainage, needs checking on the ground). It never names landowners or says anyone broke the law. It shows *where* and *when*, and the authorities decide the rest.

### 6.5 Fire-risk alert
- When large areas of wetland that are normally wet go dry in the dry season, the status strip moves to **"🟠 Riesgo de incendio: humedal seco"** (fire risk: dry wetland) and subscribers get an alert.
- This is based only on dried wetland extent. It is **not a fire forecast**, and the app says so.

### 6.6 Evidence report ⭐
- One tap creates a **dated, sourced one-page PDF in Spanish**: map, water area vs normal, flagged areas with coordinates, satellite passes used, validation score and limits.
- Made for the community association to send to **SINAC** or the **Tribunal Ambiental Administrativo**. **It replaces the aerial photos.**

### 6.7 Boat access
- Pick the town dock and see which lagoons and channels can be reached through confident water right now.
- Useful for tour guides and fishers as the water drops. Labeled **"Guía de planificación. El radar no mide la profundidad"** (a planning guide; radar doesn't measure depth).

### 6.8 Town page
- **Status strip first:** 🟢 *Agua normal para noviembre* / 🟡 *Humedal más seco de lo normal* / 🟠 *Riesgo de incendio* / 🔴 *Posible drenaje detectado*.
- **Water levels board:** latest numbers in plain words, the date of the next expected pass, and the change since the last one.
- **Subscribe to alerts.**
- **Recent resident reports.**

### 6.9 Report what you see
- Drop a pin and pick **Agua / Seco / Canal nuevo / Fuego / Contaminación** (foam, dead fish, odd colour, runoff), with an optional photo and note.
- When a report falls inside a radar result, it's marked as **agrees** or **disagrees**. The running count ("12 de 14 reportes coinciden con el radar") is shown on the town page.
- This is the ground truth satellite-only maps don't have, and it's the SDG 6.b story.

### 6.10 Pollution watch
- **Water-colour layer:** on cloud-free days, the optical images we already use (the HLS images behind OPERA DSWx-HLS) show where water looks **murky or green**, common signs of farm runoff and algae.
- Shown next to the **possible-drainage flags** and **Contaminación** reports, so people can see whether murky water lines up with drained farmland.
- **Always labeled "Señal de turbidez, no análisis químico"** (a cloudiness signal, not a chemical test). It only works on clear days, which is exactly why radar does the main job.
- Pollution reports and turbidity flags can be added to the **evidence report**.

### 6.10b Drinking-water risk (SDG 6.1)
- No satellite can test water, so this is a **risk map**, never a safety map.
- For every OpenStreetMap building or settlement: has water reached it since 1984 (JRC), is it within 5 m of the lagoon surface (Copernicus DEM), and how much cropland is within 1 km (ESA WorldCover). High, medium or low, with the reasons on hover.
- Current result: 6 high, 3 medium, 252 low of 261 mapped places (OSM is incomplete).
- Panel with the documented regional context: untreated groundwater in Los Chiles (UNED), pineapple pesticides found in northern-zone water sources (UCR CICA via Semanario Universidad, La Nación), the May 2025 rule change. Advice: ask the ASADA or AyA for a test, boil water meanwhile.

### 6.11 "¿Cómo lo sabemos?": step-by-step walkthrough
Seven steps, each with its own small legend: **I** Map → **II** Radar, earlier pass → **III** Radar, later pass → **IV** What changed → **V** Water cutoff → **VI** Compared with normal → **VII** What it means (dry areas, possible drainage, boat access).

### 6.12 Two reports from one result
- **For SINAC / the town office:** dates, satellite, method, hectares, confidence breakdown, validation scores, limits.
- **For residents:** two or three plain sentences in **Spanish** (English as a second option), e.g. *"Desde el 12 de noviembre, la laguna principal perdió unas 40 hectáreas de agua. Está un poco más seca de lo normal para esta fecha."*
- An **ask box** that only answers from the measured numbers.

---

## 7. Data (all free)

| Data | Used for | Access |
|---|---|---|
| **NISAR L2 GCOV** (L-band radar) | Current water, including under vegetation | NASA Earthdata. Validated collection `C3622241360-ASF`, provisional `C2854338529-ASF`. Over Caño Negro: **ascending track 105 and descending track 170, from June 2026 to now** |
| **OPERA DSWx-S1** (Sentinel-1 water maps) | Second source; history since 2023 | `C2949811996-POCLOUD`, Sentinel-2 tiles **16PGS / 16PGT** |
| **OPERA DSWx-HLS** (Landsat/Sentinel-2 water maps) | Second source; history; cloudy-photo layer | `C2617126679-POCLOUD`, same tiles |
| **JRC Global Surface Water** | Long-term "normal water" (the dataset behind UN 6.6.1 reporting) | Free download |
| **ESA WorldCover** | Farmland next to the wetland (for drainage flags) | Free download |
| **HAND terrain** | Removing slopes where water can't pool | Free download |
| **OpenStreetMap** | Town, dock, Río Frío, channels, roads | Free |
| **Ramsar / SINAC boundary** | The refuge outline | Ramsar Sites Information Service |

**Approximate area:** `[-84.85, 10.82, -84.65, 11.05]` (lon/lat). Narrow it to the official refuge boundary.

**Data caveats we already know:**
- **NISAR only starts in June 2026 here**, so it hasn't seen a dry season yet. The dry-season history (including 2024 El Niño) comes from **OPERA**, from 2023 on.
- **Only compare passes from the same track.** NISAR files from October onward are a newer product version (P05036) than earlier ones (P05023). Check calibration on unchanged land before comparing across versions.

---

## 8. Design rules

- **Spanish first**, English second. Plain words, no jargon on the main screens.
- **Civic, not flashy:** light theme, high contrast (WCAG AA), large type, readable on a phone in sunlight.
- **Water is always blue; drier-than-normal is brown.** Red and amber are reserved for alerts (possible drainage, fire risk).
- **Limits sit next to the result**, not behind a link.
- **Every number traces to real observations.** No fake or placeholder data on any screen.
- **Never accuse anyone.** Show where and when, never who.

---

## 9. Limits we say out loud

- **No depth.** Radar shows whether water is there, not how deep.
- **"Possible drainage" is not proof.** Natural drying, gamalote grass and farming changes can look alike. Every flag needs checking on the ground.
- **NISAR is new.** Its record here starts in June 2026. Earlier history comes from OPERA, which is 30 m resolution and C-band/optical.
- **Gaps between passes.** About 6 days, so short changes can be missed.
- **The second source isn't ground truth.** OPERA is another satellite product. That's why resident reports matter.
- **Fire risk is not a fire forecast.** It's a dry-wetland warning only.
- **Turbidity is not a pollution test.** Murky water can come from rain, sediment or algae. It's a signal to check, only on cloud-free days, never a chemical measurement.

---

## 10. Scope

**Must have:** x-ray lens + before/after slider, hover card with confidence, drying watch vs normal, possible drainage flags, evidence report (Spanish), town page with status strip, limits panel, validation score.

**Should have:** push alerts, fire-risk status, resident reports (including Contaminación), pollution watch layer, boat access, "¿Cómo lo sabemos?" walkthrough, ask box, English version.

**Nice to have:** a time strip of every pass, Palo Verde as a second site, brightness presets ("open water" and "under vegetation").

**Out:** head and hand tracking, 3D terrain, the Hwy 11 / TownBoard network features.

---

## 11. The demo story (about 3 minutes)

1. **Problem (30 s):** "Caño Negro is running out of water. It's being drained for pineapple. Locals send aerial photos to the government to prove it." Show a cloudy photo of the refuge: "and this is what a normal satellite sees."
2. **The lens:** drag the x-ray circle across the cloud, and the water appears underneath.
3. **Hover:** point at flooded grass: "Agua bajo vegetación · Confianza alta · NASA OPERA coincide."
4. **Drying watch:** this month vs normal, then flip to the **2024 El Niño dry season** to show what drying looks like.
5. **Possible drainage:** a flagged area next to farmland with dates and hectares, labeled "requiere verificación". Toggle the pollution watch layer: murky water downstream of it, plus a resident's Contaminación report.
6. **Evidence report:** one tap, a Spanish PDF ready for SINAC. "This replaces the aerial photos."
7. **For people:** a phone buzzes with an alert, and a resident report agrees with the radar.
8. **Close:** "SDG 6.6.1 for one wetland, every 6 days, through clouds and under trees, in the community's hands. The dry season starts in January, and Town Lens will be watching."

---

## 12. If it continues after the hackathon

- **Free for communities.** The community version stays free.
- **Who might pay:** SINAC and conservation programs (for monitoring protected wetlands); Costa Rica's payments-for-ecosystem-services programs (FONAFIFO, and the 2025 marine PSA pilot for Nicoya mangroves); blue-carbon projects (such as the AFD / Conservation International Gulf of Nicoya pilot); and later, wetland restoration monitoring elsewhere in Central America.
- **One line for judges:** *"It's free for communities. The business is selling the same monitoring to conservation programs and restoration projects that have to measure this anyway."*

---

## 13. Open questions

- [ ] Confirm the date of the Diario Extra El Niño article.
- [ ] Check whether dry-season fishing bans (vedas) apply in Caño Negro before mentioning overfishing rules.
- [ ] Ask the sponsor whether "lack of water" / "pollution" / "overfishing" are preferences or just examples.
- [ ] Try to reach the Caño Negro community association or the local SINAC office. Even one quote makes the impact concrete.
- [ ] Get the official refuge boundary (Ramsar or SINAC).
- [ ] Can one project be entered in more than one track?
- [ ] Is mentioning SAR-Pulse as earlier inspiration (no code reused) fine with organizers?
- [ ] Which AI credits are available at the event?
- [ ] Does the /judging rubric apply to Track 1? If so, add demo login buttons (Residente / SINAC).

---

## Sources

**The problem**
- [SINAC, Caño Negro: Aves, Agua y Gente](https://www.sinac.go.cr/ES/atc/cn/Paginas/default.aspx)
- [Ramsar information sheet, Caño Negro (1992)](https://rsistest.ramsar.org/RISapp/files/RISrep/CR541RISformer1992_EN.pdf)
- [Tico Times, "Northern wetlands vanishing" (2004)](https://ticotimes.net/2004/03/05/northern-wetlands-vanishing)
- [UCR Kioscos Ambientales, "Piñeras amenazan existencia del humedal de Caño Negro"](https://kioscosambientales.ucr.ac.cr/noticias/noticias-ambientales/863-pineras-amenazan-existencia-del-humedal-de-cano-negro.html)
- [UCR Kioscos Ambientales, "Expertos revelan peligros y destrucción en humedal Caño Negro"](http://www.kioscosambientales.ucr.ac.cr/index.php?Itemid=60&catid=40%3Anoticias-ambientales&id=1078%3Aexpertos-revelan-peligros-y-destruccion-en-humedal-cano-negro&option=com_content&view=article)
- [Mongabay Latam / Agencia Ocote, "Piñas en la mira" (2021)](https://www.agenciaocote.com/blog/2021/05/14/pinas-en-la-mira-el-monocultivo-que-se-colo-dentro-de-las-areas-protegidas-de-costa-rica/)
- [Diario Extra, El Niño and fire threat in Caño Negro](https://www.diarioextra.com/noticia/fenomeno-de-el-nino-eleva-amenazas-de-incendios-forestales-en-humedales-de-cano-negro/)
- [La República, restoration of the Caño Negro lagoon (2022)](https://www.larepublica.net/noticia/inicia-recuperacion-de-humedal-del-refugio-nacional-de-vida-silvestre-cano-negro)
- [Delfino.cr, community tourism in Caño Negro (2025)](https://delfino.cr/2025/02/descubra-cano-negro-un-destino-de-turismo-sostenible-impulsado-por-su-comunidad)
- [SINAC tourism diagnostic for Caño Negro communities](https://www.sinac.go.cr/ES/transprncia/Planificacin%20y%20Gestin%20BID/Gesti%C3%B3n%20Sostenible%20del%20Turismo%20Sector%20Privado/Zona%20de%20Influencia%20RNVSM%20Ca%C3%B1o%20Negro/ANALISIS%20RNVSM%20CA%C3%91O%20NEGRO%20%20Y%20COMUNIDADES%20DE%20INFLUENCIA%20FINAL.pdf)
- [SINAC, Inventario de los Humedales de Costa Rica (2008)](https://www.sinac.go.cr/ES/docu/Inventario%20Nacional%20Humedales/Inventario%20de%20los%20Humedales%20de%20Costa%20Rica%202008.pdf)
- [Costa Rican wetlands vulnerability index (2023)](https://journals.sagepub.com/doi/10.1177/03091333221134189)

**SDG 6.6.1 and existing work**
- [UNEP, SDG indicator 6.6.1](https://sdgs.unep.org/indicator661)
- [Ramsar COP15, SDG contributions](https://www.ramsar.org/sites/default/files/2025-04/COP15_15_sdg_contributions_e.pdf)
- [UNEP-DHI, Global Wetland Watch](https://unepdhi.org/global-wetland-watch-mapping-and-monitoring-changes-to-wetland-ecosystems/)
- [SEI, WetSAT-ML](https://www.sei.org/projects/wetsat-ml-wetlands-flooding-extent-and-trends-using-satellite-observations-and-machine-learning/) · [EGU26 abstract](https://meetingorganizer.copernicus.org/EGU26/EGU26-16380.html)
- [L-band radar and the Ramsar Convention (Palo Verde study)](https://www.researchgate.net/publication/229719631_The_potential_of_long-wavelength_satellite-borne_radar_to_support_implementation_of_the_Ramsar_Wetlands_Convention)
- [ICEYE flood insights](https://www.iceye.com/insurance/sizing-losses) · [Floodbase](https://floodbase.com/)

**Data**
- [NASA, NISAR data overview](https://science.nasa.gov/mission/nisar/data/)
- [Earthdata, NISAR provisional GCOV](https://www.earthdata.nasa.gov/data/catalog/asf-nisar-l2-gcov-provisional-v1-1)
- [Earthdata, NISAR composite release IDs](https://www.earthdata.nasa.gov/data/platforms/space-based-platforms/nisar/nisar-composite-release-id-crid)
- [Earthdata, OPERA near-global DSWx](https://www.earthdata.nasa.gov/data/projects/nsite/solutions/opera-near-global-dswx-product-suite)
- [ARSET 2026 surface water training](https://www.earthdata.nasa.gov/s3fs-public/2026-10/arset-2026-surfacewater-part2.pdf)

**Business context**
- [World Bank, Costa Rica marine PSA for mangroves (2025)](https://www.worldbank.org/en/news/feature/2025/06/05/costa-rica-banco-mundial-pioneros-uso-pagos-servicios-ambientales-marinos-proteger-manglares)
- [AFD, Gulf of Nicoya blue carbon pilot](https://www.afd.fr/en/projects/pilot-project-blue-carbon-ecosystems)
- [CATIE, FONAFIFO ecosystem-service monitoring](https://www.catie.ac.cr/?p=14538)
