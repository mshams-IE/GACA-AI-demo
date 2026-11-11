# SE Executive Grid Intelligence

An executive decision workspace for outages, substations, customer impact and restoration planning. It is built around one persistent **Grid & Operations Digital Expert / الخبير الرقمي للشبكة والعمليات**, supported by an AI Operations Team that investigates in the open.

This app is separate from the multi-domain app in the parent [`/agent`](../) folder and does not replace or deploy over that publication.

## Run

```bash
cd se-executive-grid-intelligence
npm install
npm run dev              # http://127.0.0.1:5180
```

| Command | Purpose |
| --- | --- |
| `npm run build` / `npm run preview` | Production build in `dist/` and a local preview |
| `npm run build:offline` | One self-contained `dist-offline/index.html` (about 4 MB) that opens by double-click with no network: fonts, map boundaries, the MapLibre worker and logos are inlined |
| `npm test` | Vitest: geography, time zones, telemetry, KPIs, planner, orchestrator, expert |
| `npm run test:e2e` | Playwright journeys (first run: `npx playwright install chromium`) |
| `npm run lint` | oxlint |

Designed for 1920×1080 at presentation distance. The top bar holds text size (100/112/125%) and full-screen controls. The layout also adapts to laptops and phones. Arabic (RTL) is the default; append `?lang=en` or use the language button. The map is never mirrored.

Deep links: `#/outages?ss=SS-RYD-247`, `#/planning?budget=7`, `#/?region=riyadh`.

## Presenter walkthrough

Open the presenter bar with the clapperboard button in the top bar. Use ▶ to autoplay, or step with ‹ › (or the arrow and PageUp/PageDown keys). ↺ resets the session and clock.

1. **National situation** (12:55 AST). Show the four KPIs; each ⓘ explains its definition. Point out the Riyadh stress notice: demand is 220 MW above forecast and regional capacity is 380 MW lower.
2. **A transformer trips.** The clock replays through 13:05 AST, when TX-RYD-247-A at North Riyadh 247 trips. Six feeders and 13,032 connections lose supply, including a hospital on one of its two feeders.
3. **Drill into Riyadh.** The map flies Kingdom → Riyadh → North Riyadh 247. A popover shows loading, interruptions and health.
4. **Substation investigation.** Walk through:
   - load against the 90% policy limit;
   - top-oil temperature crossing the alarm and trip thresholds;
   - the one-line diagram with tripped and planned-outage units;
   - the staged timeline (observation → detection → investigation → recommendation → response);
   - the hospital on dual feeders.

   The cause is presented as a *suspected driver* until inspection confirms it.
5. **Ask the expert.** "What should I be concerned about right now?" Then try follow-ups such as "why?", "what about the other option?" or "this substation". Every answer shows the scope it used.
6. **The operations team investigates.** The expanded graph shows the orchestrator, then topology, diagnostics and customer impact in parallel, then planning, validation and briefing. Click any node to see its tool inputs, findings and evidence.
7. **Compare options.**
   - At SAR 5M, two load transfers plus the mobile substation restore all 13,032 connections within 12 h. 9,567 connections stay exposed to a second trip.
   - At SAR 7M, the plan also removes that exposure.
   - At SAR 10M, the screen explains that the extra budget buys nothing more.
   - Try +8% demand: the transfers lose headroom.
8. **Brief and action.** The bilingual brief can be printed or downloaded. "Assign for operational review" records a local action (`ACT-###`).

Optional drill: in the expanded agent view, choose a *failure drill* (for example *Diagnostics · permanent*) and re-run. The failed step blocks the recommendation. Change the budget or the substation after a run and the result is marked stale.

## What the app does and does not do

- All operational data is a coherent reference snapshot (`src/data/snapshot.ts`, version `OPS-2026.08.12-1430`). There are no SCADA, OMS, GIS, CIS or live AI integrations.
- The Digital Expert runs locally against that snapshot through the `ExpertProvider` interface (`src/services/expert.ts`). A remote model can be plugged in later through `setExpertProvider`.
- Substation, feeder, transformer and incident identifiers are illustrative. They are not a verified inventory of Saudi Electricity assets.
- "Assign for operational review" only stores a record in the browser (localStorage). It does not authorise or trigger breaker operations, switching, crew dispatch or customer communications.
- Load-transfer figures are indicative headroom calculations, not switching plans. MVA ratings are converted to MW only with the stated 0.95 power factor.
- The health index is a weighted heuristic, not a failure probability. The app shows no confidence percentages and no SAIDI/SAIFI.
- Timestamps are stored in UTC and displayed in Asia/Riyadh (AST, UTC+3).

## Provenance

| Item | Source |
| --- | --- |
| Region boundaries | [geoBoundaries](https://www.geoboundaries.org/) gbOpen SAU ADM1 (OpenStreetMap contributors, Wambacher), ODbL 1.0, simplified. Attribution is shown on the map. |
| Logos (`src/assets/brand/`) | Saudi Electricity wordmarks taken from the public site se.com.sa for this reference build. Replace them with the official brand-kit files before external distribution. No logo was redrawn or invented. |
| Typeface | IBM Plex Sans Arabic via `@fontsource` (SIL OFL), bundled locally |
| Map renderer | MapLibre GL JS (BSD-3). An SVG renderer from the same boundaries is used when WebGL is unavailable. |
| Agent graph | React Flow (`@xyflow/react`, MIT) |
| Palette | `#0066CC`, `#001F5E`, `#1FBC8E`, `#E6F2FF`, `#F5F6F9`, `#E6E9EF`. Amber and red are reserved for severity. |

"Powered by Cloudera" appears once, in the navigation rail. The app makes no endorsement or compliance claims on behalf of Saudi Electricity.

## Layout

```
src/data         snapshot + ADM1 GeoJSON
src/domain       types, time (Asia/Riyadh), network/thermal model, analytics, planner
src/services     typed tools, agent orchestrator, Digital Expert
src/app          store, controllers, shell, i18n
src/features     map, agents, expert, substation, planning, briefs, presenter
src/pages        Overview, Outages & Substations, Response Planning, Executive Briefs
e2e              Playwright journeys
scripts          screenshot and offline-check helpers
```
