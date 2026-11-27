# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React + TypeScript + Vite + Tailwind CSS v4 + Radix primitives, the same base as the user's Inklit project, plus MapLibre GL for maps. Built as a static site. Hosting is likely AWS (the event has AWS mentors), e.g. S3 + CloudFront or Amplify Hosting; Vercel is the fallback. Radar processing (Python, NISAR + OPERA) runs offline and ships its outputs (images, GeoJSON, JSON stats) as static files.

## Users

**Primary: the Caño Negro community association and residents** (Caño Negro, Los Chiles, Alajuela, Costa Rica). Today they prove the wetland is shrinking by sending aerial photos to SINAC. They read Spanish, mostly on phones, often outdoors, and are not remote-sensing people. Their job: see how much water the wetland has compared to normal, spot areas that look drained, and send dated evidence to the authorities.

**Secondary:** boat guides and fishers (which lagoons and channels are reachable, is it drier than usual) and SINAC rangers of the Área de Conservación Arenal Huetar Norte, who mostly meet the product through the evidence report.

**Evaluators:** K-Dub Hacks 2026 Track 1 judges (UN SDG, sponsor First Sons Solutions). They see the product through a ~3-minute demo and must understand the impact without radar knowledge.

## Product Purpose

Town Lens measures how much water a protected wetland has and how it changed, every NISAR radar pass (about every 6 days), through cloud and under vegetation, and turns it into plain-Spanish status, alerts and a ready-to-send evidence report. It exists because Caño Negro is running out of water (natural dry seasons plus drainage for pineapple and cattle), clouds hide it from normal satellites, and the community has no automatic way to prove what is happening.

Success: a resident understands the wetland's state in seconds, and the association can send SINAC a dated, sourced report instead of aerial photos. For the hackathon: judges understand "Caño Negro is running out of water and this proves it" and see SDG 6.6 / indicator 6.6.1 measured for one community.

## Positioning

Town-scale, Spanish-first wetland monitoring with alerts and evidence reports, built on NISAR's L-band radar (sees under trees and floating grass) and validated against NASA OPERA water maps. Neighbours: Global Wetland Watch (national maps for SDG reporting), SEI WetSAT-ML (open-source Sentinel-1 tool for researchers), ICEYE / Floodbase (commercial flood data). None is a community-facing tool for one wetland.

## Operating Context

- Area: Caño Negro National Wildlife Refuge, a SINAC-managed Ramsar site. Main lagoon about 800 ha, nearly dry January–April.
- Data: NISAR L2 GCOV (ascending track 105, descending track 170; June 2026 onward here), OPERA DSWx-S1 and DSWx-HLS (2023 onward; tiles 16PGS/16PGT), JRC Global Surface Water, ESA WorldCover, HAND, OpenStreetMap.
- Results are per radar pass and compared with "normal for this month" built from OPERA history.
- Demo happens in late November 2026 (end of the rainy season). The 2024 El Niño dry season (from OPERA) is the drying example.
- Full product definition, features, limits and sources: `plan.md`.

## Capabilities and Constraints

- Core features: x-ray lens over a cloudy photo, before/after slider, "¿Hay agua aquí?" hover card with confidence and reasons, drying watch vs normal, possible-drainage flags, evidence report (Spanish PDF), town page with status strip, limits panel, validation score.
- Secondary: push alerts, fire-risk status, resident reports (Agua / Seco / Canal nuevo / Fuego / Contaminación), pollution watch (turbidity on clear days), boat access, "¿Cómo lo sabemos?" step-by-step walkthrough, ask box, English version.
- Terminology: "humedal", "laguna", "pasada del radar" (radar pass), "normal para este mes", "posible drenaje", "requiere verificación en campo", "confianza alta / media / baja".
- Radar cannot measure depth or pollution; turbidity is only a signal; possible drainage is never proof.
- Undecided: exact AWS hosting setup; whether push alerts and resident reports use Firebase or an AWS equivalent.

## Brand Commitments

Name: **Town Lens** (working name). Spanish first, English second. No other binding brand assets.

## Evidence on Hand

- Researched problem facts with sources in `plan.md` (SINAC, Ramsar sheet, Tico Times, UCR Kioscos Ambientales, Mongabay, Diario Extra, La República).
- Verified data coverage: NISAR passes over Caño Negro on Oct 24, Oct 31, Nov 5, Nov 12, Nov 17, Nov 24 2026 (and earlier back to June); OPERA DSWx granules since 2023.
- No processed results yet. No users, testimonials, partners or quotes. Never fabricate numbers, quotes, partners or validation scores; placeholder figures must be visibly marked as examples until real outputs exist.

## Product Principles

1. **Every number traces to a real observation.** Show the pass date, satellite and source next to results.
2. **Plain Spanish over jargon.** A resident should get the state of the wetland without knowing what radar is.
3. **Show where and when, never who.** Flags never name landowners or claim wrongdoing.
4. **Limits sit next to the result.** Depth, confidence, gaps between passes and the "requiere verificación" label are always visible, not behind a link.
5. **Evidence over alarm.** Calm, specific, dated statements that someone can act on.

## Accessibility & Inclusion

Spanish-first copy with an English toggle. Phone-first and readable outdoors in bright sun (high contrast, WCAG AA minimum, large type). Colour is never the only carrier of meaning (water vs drier-than-normal vs alerts also use labels and patterns). Honour reduced motion.
