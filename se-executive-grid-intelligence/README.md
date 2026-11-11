# SE Executive Grid Intelligence

Executive decision workspace focused on **outages, substations, network reliability, customer impact, and restoration planning**.

Separate from the multi-domain app in the parent [`/agent`](../) folder — does not replace or deploy over that publication.

## Run locally

```bash
cd se-executive-grid-intelligence
npm install
npm run dev
```

Open http://127.0.0.1:5180 — **requires a local dev server** (MapLibre + bundled assets; not a double-click HTML file).

```bash
npm run build
npm run preview
npm test
npm run test:e2e   # installs browsers on first run: npx playwright install
```

## Data provenance

All operational records come from **`src/data/operationalSnapshot.ts`** (local snapshot adapter). Asset IDs and coordinates are **reference demo data**, not verified SE operational inventory. Connector status: **local snapshot** — no live SCADA/OMS/AI endpoint.

Replace data by editing the snapshot and GeoJSON under `public/maps/`.

## Presenter walkthrough

1. Executive Overview — national KPIs, map, Riyadh incident priority.
2. Select **North Riyadh 247** on the map; open substation details.
3. Ask the Digital Expert (Arabic default): “بماذا يجب أن أقلق الآن؟”
4. **Run investigation** — watch AI Operations Team graph complete with tool outputs.
5. Response Planning — compare options at SAR 5M vs 7M.
6. Executive Briefs — download HTML or print; **Assign for operational review** (local action record only).

## Branding

Palette: `#0066CC`, `#001F5E`, `#1FBC8E`, `#E6F2FF`, `#F5F6F9`. Logos under `public/brand/` are reference wordmarks until official SVG fonts are supplied from your asset kit.

## Cloudera

Small “Powered by Cloudera” in navigation — no platform marketing page.
