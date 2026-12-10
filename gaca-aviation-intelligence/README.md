# GACA Executive Aviation Intelligence

An executive decision workspace for the General Authority of Civil Aviation (GACA). It joins data from five ecosystem providers: airport operators, Matarat, Saudi Arabia Railways (SAR), Saudi Logistics Services (SAL) and the Ministry of Transport and Logistic Services (MoTLS). From that data it predicts problems before any single dashboard shows them, simulates decisions across entities, and prepares an action plan that people approve. It opens on a gallery of **Digital Experts / الخبراء الرقميون**. Each expert leads a team of AI specialists and calls the ones a question needs, in the open, before answering.

> **All operational data is synthetic.** Published GACA figures (2030 targets, 2025 results, Hajj 1446) are labelled *Published*; everything else is labelled *Synthetic*. See [`docs/data-dictionary.md`](docs/data-dictionary.md).

This app was derived from the Saudi Electricity demo (`SE-AIdemo`) and keeps its look, its UX and its demo mechanics. That repository is unchanged. This folder is the separate GACA implementation.

## Run

```bash
cd gaca-aviation-intelligence
npm install
npm run dev              # http://127.0.0.1:5180
```

| Command | Purpose |
| --- | --- |
| `npm run build` / `npm run preview` | Production build in `dist/` and a local preview |
| `npm run build:offline` | One self-contained `dist-offline/index.html` that opens by double-click with no network |
| `npm test` | Vitest: Hajj model invariants, storyFacts, EN/AR question bank, grounding checks, model proxy |
| `npm run test:e2e` | Playwright journeys (first run: `npx playwright install chromium`) |
| `npm run data:export` | Writes the synthetic dataset as CSV plus `validation.json` to `data-export/` |
| `npm run lint` | oxlint |

The app is designed for 1920×1080 at presentation distance and adapts to laptops and phones. Arabic (RTL) is the default. Append `?lang=en` or use the language button to switch. The map is never mirrored.

Deep links: `#/` (Digital Experts), `#/experts/faisal/chat` (also `noura`, `omar`, `sarah`, `khalid`, `reem`), `#/overview?airport=JED`, `#/predict`, `#/ecosystem`, `#/simulator?scenario=optimized`, `#/strategy`, `#/briefs`, `#/architecture`, `#/wall`, `#/pack`.

## The storyline: Operation Seamless Hajj

The simulated "now" is **2 May 2027, 10:00 AST**, in the run-up to Hajj 1448. Arafah is approximate, about 15 May 2027.

- **Today's report** (`?view=report`) is the daily aviation report as it circulates today. Riyadh leads on delayed departures, so that is where attention goes. Jeddah looks normal.
- **With Digital Experts** (`?view=experts`) reads the same airports forward. Jeddah breaches its passenger processing capacity in about 72 hours. Rail seats to Makkah, Hajj buses, the ground equipment shared with SAL cargo, and a Matarat maintenance window all squeeze the same hours. Each entity, looking at its own data, sees a situation that looks manageable.
- **Decision Simulator.** It runs five scenarios through an hourly queue model of JED: no intervention, airport-only, rail-only, cross-entity coordinated, and an AI-optimised package. Airport measures alone push the queue to the kerb. Rail alone cannot help while the terminal is the bottleneck. Coordinated action helps a lot but still peaks at 75 minutes in the terminal. The optimiser searches every feasible package within each entity's constraints and finds one that meets both 60-minute standards for less than the coordinated plan.
- **Briefing Center.** It holds a bilingual action plan with owners, deadlines and benefits. Each action is *sent for approval* to its accountable entity. The platform recommends and people decide. It also shows a *Traditional reporting vs AI* comparison.

Every figure in narration, KPIs, the command wall and the executive pack comes from `storyFacts()` (`src/domain/facts.ts`). That function computes them from the synthetic data and models, so no figure is typed in.

## Pages

| Page | What it shows |
| --- | --- |
| Digital Experts | Six experts. **Faisal**: national aviation intelligence. **Noura**: Matarat infrastructure and readiness. **Omar**: passenger experience and mobility. **Sarah**: Vision 2030 strategy. **Khalid**: cargo and logistics (SAL). **Reem**: predictive analytics and risk. |
| Command Center | The headline insight (report against AI), KPIs, the digital twin map (risk, traffic, rail and ground links, cargo), the AI Aviation Team and the priority airports |
| Predictive Center | A 7-factor risk ranking against the delay ranking, and the JED forecast with a P10–P90 band and the breach point. It also shows model cards (MAPE) and the datasets used. |
| Ecosystem | What each of the five entities sees, and the combined GACA view |
| Decision Simulator | Scenarios, lever sliders with owners, lead times and constraints, a demand shock, validation checks and approvals |
| Vision 2030 & Strategy | Tabs for Vision 2030 (published targets against the projection, project acceleration and spill), Logistics hub, Passenger experience, Resilience, and Regulatory intelligence (recommendations, not determinations) |
| Briefing Center | The action plan, the actions tracker and Traditional vs AI |
| Technology Architecture | The existing Cloudera lakehouse (DataFlow, Spark, Iceberg, Impala, SDX) and the proposed capabilities (streaming, inference, agents, models, RAG). Includes an animated trace of the Jeddah warning end to end, and standalone and enterprise-connected modes. |
| Command Wall / Executive Pack | Full-screen wall with an auto tour, and a five-slide executive pack |

## Digital Experts and the AI team

The agent team is an orchestrator and four specialists working in parallel: airports, rail and ground, cargo, and readiness. Forecasting, simulation, validation and briefing follow. `planTeam` (`src/services/team.ts`) calls only the specialists a question needs. Routing (`src/services/routing.ts`) hands an out-of-scope question to the expert who owns the topic. Each expert keeps its own thread. The scope is shared across experts: airport, clock, scenario and levers.

## Connecting a language model

Without configuration, the experts answer with the local engine (`src/services/expert.ts`). To use a model, set these server-side environment variables. Any OpenAI-compatible chat completions endpoint works, for example a Cloudera AI Inference endpoint ending in `/v1`.

| Variable | Example |
| --- | --- |
| `EXPERT_BASE_URL` | `https://<inference-host>/namespaces/serving-default/endpoints/<name>/v1` |
| `EXPERT_MODEL` | the served model id |
| `EXPERT_API_KEY` | the endpoint token |

Azure OpenAI is detected from the host. `EXPERT_API_VERSION` defaults to `2024-10-21`. Put the variables in the hosting environment or in an uncommitted `.env.local`. **Never commit credentials.** Only `api/expert.ts` reads them, and the key never reaches the browser.

The model calls typed tools (`src/services/llmTools.ts`), for example `assess_airport_pressure`, `assess_mobility`, `forecast_risk`, `study_interventions`, `validate_plan` and `build_action_plan`. Before an answer is accepted, every figure in the model's text must appear in a tool result, and every airport or dataset identifier must exist. Otherwise the local answer is shown. Honest limits and clarifying questions are always answered locally. To try the path without an endpoint, run `node scripts/mock-llm.mjs` and see the comments in that file.

## Presenter and exhibition mode

The presenter (top-bar button) plays four stories with bilingual captions and optional narration:
- **Operation Seamless Hajj**: the full 15–20 minute journey;
- **Vision 2030 capacity**;
- **Logistics hub**;
- **Passenger journey**.

`#/?kiosk=1` loops them unattended. Options:
- `stories=hajj,vision,cargo,experience`
- `langs=ar,en`
- `voice=1`
- `idle=60`
- `reload=10`
- `tour=1`

Machine setup is in [`docs/exhibition-setup.md`](docs/exhibition-setup.md).

## Branding

Cloudera branding is the default. `?brand=gaca` switches to a **provisional** GACA text wordmark and palette, both marked as provisional in the UI and in the code. No GACA logo is committed, because this repository is public and no verified brand kit was provided. Replace `src/assets/brand/gaca-wordmark-provisional-*.svg` and the `html[data-brand='gaca']` palette in `src/index.css` with official assets before any external use.

## What the app does and does not do

- All operational data is synthetic and deterministic. There are no integrations with airport, Matarat, SAR, SAL, MoTLS or GACA systems. In an enterprise-connected deployment, the same tools would query the governed lakehouse tables listed in the data dictionary.
- Recommendations are not determinations. Regulatory rankings prioritise reviews. Only authorised GACA staff make decisions.
- "Send for approval" stores a record in the browser only. It does not instruct any entity.
- Capacities, costs, lever limits and thresholds are illustrative planning assumptions. The 60-minute waits are planning thresholds, not regulations.
- Timestamps are stored in UTC and displayed in Asia/Riyadh (AST, UTC+3).

## Provenance

| Item | Source |
| --- | --- |
| Published figures | GACA website (Saudi Aviation Strategy, 2025 results, Hajj 1446 operations). Links are in `PUBLISHED.sources`. |
| Airport codes and locations | Public IATA/ICAO references |
| Region boundaries | [geoBoundaries](https://www.geoboundaries.org/) gbOpen SAU ADM1 (OpenStreetMap contributors), ODbL 1.0, simplified |
| Neighbouring countries | Natural Earth via `world-atlas` (public domain) |
| Expert portraits | AI-generated. They do not depict any real person. |
| Typefaces | IBM Plex Sans Arabic and Plus Jakarta Sans via `@fontsource` (SIL OFL) |
| Map, graph | MapLibre GL JS (BSD-3) with an SVG fallback, React Flow (MIT) |

## Layout

```
src/data/aviation   synthetic master data, operations, monthly history, cargo, experience, regulatory, knowledge base, catalogue
src/domain          types, time, models (hajjModel, forecast, risk), storyFacts
src/services        typed tools, agent orchestrator, team planner, routing, NLU, Digital Expert, LLM tools
src/app             store, controllers, shell, i18n, brand
src/features        map, report, dashboard, airport, agents, expert, briefs, presenter, architecture
src/pages           experts, command center, predictive, ecosystem, simulator, strategy, briefs, architecture, wall, pack
api                 server-side model proxy (/api/expert)
scripts             data export, offline check, mock LLM
docs                data dictionary, exhibition setup
```
