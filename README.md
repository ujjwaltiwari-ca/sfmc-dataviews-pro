# DataViews.pro

**SFMC Data View Reference & SQL Workspace** — an interactive schema browser and SQL generator for Salesforce Marketing Cloud practitioners.

Live at [dataviews.pro](https://dataviews.pro).

## What it does

- Browse **33 system Data Views** with field types, descriptions, join metadata, retention badges, and **known limitations** (⚠ on each card)
- **Search** across tables and fields (`field:JobID` syntax); hover relations to cross-highlight FK paths
- **Select cards** on the canvas and generate SQL with **BFS auto-join** pathfinding (Pathfinder)
- **SQL Sandbox** with safe-by-default utilities (30-day lookback, exclude test sends, unique events), subscriber filters, and Enterprise BU mode (`Ent.` prefix)
- **28 starter templates** across deliverability, engagement, journeys, SMS, and automation — filter by category or search
- **Query history** and **shareable workspace URLs** — copy link to preserve selections and sandbox settings
- No accounts or sign-in — everything runs in the browser
- Static **SEO reference pages** at `/views/{table}/` and **16 practitioner SQL guides** at `/guides/`

## Tech stack

| Layer | Choice |
|-------|--------|
| UI | Vite + React 19 + TypeScript |
| Styling | Tailwind CSS |
| SQL editor | CodeMirror 6 (`@uiw/react-codemirror`) |
| Hosting | Vercel |

## Local development

```bash
npm install
cp .env.example .env.local   # optional — GA is the only env var
npm run dev
```

Open `http://localhost:5173`.

### Environment variables

See `.env.example`. Summary:

| Variable | Scope | Purpose |
|----------|-------|---------|
| `VITE_GA_MEASUREMENT_ID` | Client | Google Analytics override (defaults to the dataviews.pro property in `src/constants/analytics.ts`) |

The site is fully static: no API routes and no server-side state.

## Scripts

```bash
npm run dev      # Start dev server
npm run build    # Typecheck + production build (regenerates SEO/legal static pages)
npm run preview  # Preview production build
npm test         # Vitest unit tests
npm run lint     # ESLint
```

## Project structure

```
src/
  components/     # UI (Header, DataViewCard, SqlGenerator, …)
  constants/      # Brand, canvas density, sandbox layout
  data/schemas/   # SFMC Data View field definitions (source of truth)
  build/          # SEO + legal static page generators
  utils/          # SQL generator, workspace URL persistence, schema explorer
public/views/     # Generated static reference HTML (do not hand-edit)
public/guides/    # Generated practitioner SQL guides (do not hand-edit)
public/data-360/  # Generated Data 360 crosswalk (source: src/data/data360Crosswalk.ts)
```

## Workspace URL sharing

Selections and sandbox preferences sync to the query string (`?seg=core&t=_Sent,_Open&sb=1`, …). Use **Copy link** in the command toolbar to share with colleagues.

## SQL Sandbox tabs

| Tab | Description |
|-----|-------------|
| **Live Query** | Card-driven SQL generation with Pathfinder joins and utility toggles |
| **Starter Templates** | 28 practitioner patterns — filter by category or search |
| **History** | Local snapshots of recent SQL (last 20, browser-only) |

Safe SQL defaults (30-day lookback, test-send exclusion) apply automatically when you select tracking views.

## SEO static pages

`npm run build` regenerates:

- `/views/` — index of all data views
- `/views/{slug}/` — per-table reference with example SQL
- `/guides/` — **16** practitioner SQL articles (joins, deliverability, journeys, SMS, performance)
- `/privacy/`, `/terms/`
- `public/sitemap.xml`

Guide source of truth: `src/content/seoGuides.ts`. Limitation notes: `src/data/tableMetadata.ts`.

## License

Proprietary — © Ujjwal Tiwari. All rights reserved.
