# SE Executive Intelligence

Bilingual (English / Arabic, RTL) executive dashboard demo for Saudi Electricity. Four **Digital Experts**, simulated agents and data products, interactive regional scenarios, verification panels, and a 20-product data marketplace.

## Quick start

```bash
npm install
npm run dev
```

Open http://127.0.0.1:5173

## Builds

| Command | Output |
|---------|--------|
| `npm run build` | Standard SPA in `dist/` |
| `npm run build:offline` | Single-file dashboard in `dist/offline/index.html` (air-gapped demo) |
| `npm run preview` | Serve production build |

## Features (simulated)

- **Customer & Revenue**, **Grid & Operations**, **Strategy & Growth**, **Data & Commercial Value** experts
- Chat with deterministic Q&A, agent workflow inspector, evidence verification
- Saudi regional schematic map, sliders for budget/tariff/demand/EV radius
- Marketplace: request → pending → approve → reuse
- Presentation mode, downloadable HTML brief

Data, agents, approvals, and external integrations are **simulated**. Cloudera governed-data narrative is included under Architecture & Governance.

## Branding

Place official assets in `public/branding/` (default: `se-mark.svg` placeholder).
