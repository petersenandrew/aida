# Aida EHR Demo

A mock EHR and an AI sidebar, built as two separate apps that share a
component library and a set of data contracts.

## How the project is laid out

```
contracts/          @app/contracts   Data shapes (Zod schemas + types) both sides agree on
ui/                 @app/ui          Shared React components, styles and design tokens
  src/                               One .tsx + one .css per component, tokens.css, base.css
  gallery/                           Preview page showing every component (npm run dev:ui)
ehr/
  server/           @app/ehr-server  EHR API on :3001, backed by SQLite
    src/                             Express routes and the database repo
    db/                              schema.sql and the seed script
    data/seed/                       Fictional patients and practitioners (JSON)
  web/              @app/ehr-web     EHR screens on :5173 (patient list, chart, compare pane)
sidebar/
  server/           @app/sidebar-server  Sidebar API on :3002, where AI model calls go
    src/ehrClient.ts                 The only place the sidebar reads EHR data
  web/              @app/sidebar-web     Sidebar screens on :5174
docs/                                Reference notes (Epic UI layout)
```

### How the pieces talk to each other

```
 EHR web :5173 ──/api/ehr──▶ EHR server :3001 ──▶ SQLite (ehr/server/data/ehr.db)
    │                              ▲
    │ iframe ?patientId=…          │ HTTP + API token, validated with @app/contracts
    ▼                              │
 Sidebar web :5174 ──/api/sidebar──▶ Sidebar server :3002 ──▶ (AI models)
```

- The **EHR** works on its own. You can browse patients, open charts and check
  off tasks. It hosts the sidebar in an iframe in the **Sidebar** tab and
  passes the current patient in the URL.
- The **sidebar** never touches the EHR's code or database. Its server reads
  patient data from the EHR's HTTP API in `sidebar/server/src/ehrClient.ts`,
  and validates each response against `@app/contracts`. The EHR can change its
  internals freely as long as those responses keep their shape.
- The **compare pane** on the right of the chart is the EHR's own feature for
  pinning chart activities side by side. It isn't the AI sidebar; the sidebar
  is one tab that can live inside it.

### Rules that keep the sides separate

- `ehr/*` and `sidebar/*` never import from each other.
- Both sides can import `@app/contracts` and `@app/ui`.
- Changing an EHR API response shape means changing `contracts/` first.

## Where to make changes

| I want to… | Edit |
| --- | --- |
| Restyle a button, panel, tab, dialog… | `ui/src/<Component>.css`. Preview with `npm run dev:ui` |
| Change colors or fonts everywhere | `ui/src/tokens.css` |
| Add a reusable component | `ui/src/`, export it from `ui/src/index.ts`, add it to `ui/gallery/main.tsx` |
| Change EHR screen layout | `ehr/web/src/` (styles in `ehr.css`) |
| Change EHR data or endpoints | `ehr/server/` |
| Build sidebar features or AI calls | `sidebar/server/src/` and `sidebar/web/src/` |
| Plug in an AI model (hosted or offline) | Add an adapter in `sidebar/server/src/model.ts`, pick it with `SIDEBAR_SERVER_MODEL` |
| Change discharge indicators or stages | `sidebar/server/src/dischargeStage.ts` (stages in `contracts/sidebar.ts`) |
| Add a sidebar component the AI can pick | `contracts/sidebar.ts` (schema) and `sidebar/web/src/GeneratedView.tsx` (renderer) |

### How the sidebar decides what to show

1. The EHR posts the nurse's open activity and sub-tab into the sidebar frame (`SidebarFrame.tsx`).
2. The sidebar web calls `POST /api/sidebar/patients/:id/view` with that context.
3. The sidebar server pulls the chart from the EHR API, shrinks it to a snapshot (`snapshot.ts`),
   estimates the discharge stage (`dischargeStage.ts`, cached until the chart changes), then picks
   and fills components for the current activity (`composeView.ts`).
4. Both AI steps go through `ModelClient` in `model.ts`. The default `stub` model returns each
   step's rule-based fallback, so everything runs offline.

## Requirements

- Node.js 22.13 or newer (the built-in `node:sqlite` module needs no flag from 22.13)
- npm

```cmd
node --version
```

## First run on a new computer

From the repository root, in Command Prompt (`cmd.exe`):

```cmd
npm ci
copy .env.example .env
npm run seed
npm run dev
```

Then open <http://localhost:5173>, open a patient, and click the `‹` tab on
the right edge to show the compare pane with the Sidebar.

`npm run seed` creates `ehr/server/data/ehr.db` from the committed seed files.
The database is a generated local file. Don't commit it.

### Configure `.env`

Keep `.env` at the repository root. All four apps read it. Each setting is
named after the app that reads it (`EHR_SERVER_`, `EHR_WEB_`, `SIDEBAR_SERVER_`,
`SIDEBAR_WEB_`). The `_WEB_` settings are bundled into the browser. Use the same
value for all three token settings:

```env
EHR_SERVER_PORT=3001
EHR_SERVER_API_TOKEN=local-demo-token
EHR_SERVER_PRACTITIONER_ID=nurse-a
EHR_WEB_API_TOKEN=local-demo-token
EHR_WEB_SIDEBAR_URL=http://localhost:5174
SIDEBAR_SERVER_PORT=3002
SIDEBAR_SERVER_EHR_URL=http://127.0.0.1:3001
SIDEBAR_SERVER_EHR_TOKEN=local-demo-token
SIDEBAR_SERVER_MODEL=stub
SIDEBAR_WEB_EHR_URL=http://localhost:5173
```

The token is only for the local demo. Do not commit `.env`. Every setting
except the three tokens has a default.

## Commands

```cmd
:: Run everything (EHR + sidebar, servers + screens)
npm run dev

:: Run one side on its own
npm run dev:ehr
npm run dev:sidebar

:: Preview the shared component library
npm run dev:ui

:: Rebuild the local database from seed data
npm run seed

:: Type check every package
npm run typecheck

:: Production build of both screens, then serve them from their servers
npm run build
npm start
```

When you run `npm start`, the EHR is at <http://localhost:3001> and the sidebar
at <http://localhost:3002>. Set `EHR_WEB_SIDEBAR_URL=http://localhost:3002`
before `npm run build` so the EHR frames the built sidebar.

## Verify the app

While `npm run dev` is running, these should respond:

```cmd
curl http://localhost:3001/api/ehr/health
curl http://localhost:3002/api/sidebar/health
curl http://localhost:5174/api/sidebar/patients/pt-001/context
curl -X POST http://localhost:5174/api/sidebar/patients/pt-001/view -H "content-type: application/json" -d "{\"activity\":\"MAR\",\"subtab\":\"Scheduled\"}"
```

The first two return `{"side":"ehr","ok":true}` and
`{"side":"sidebar","ok":true}`. The third returns pt-001's chart, which proves
the sidebar can read the EHR. The fourth returns the generated sidebar view
(discharge stage plus components) for a nurse on the MAR.

## Troubleshooting

1. **Blank EHR page.** Check that the database exists:

   ```cmd
   if exist ehr\server\data\ehr.db (echo Database found) else (echo Database missing)
   ```

   If it reports `Database missing`, run `npm run seed`.

2. **"EHR authentication required" or the sidebar shows a 502.** Make sure
   `.env` exists and that `EHR_SERVER_API_TOKEN`, `EHR_WEB_API_TOKEN` and
   `SIDEBAR_SERVER_EHR_TOKEN` have the same value. Restart `npm run dev` after changing `.env`.

3. **"Port … is already in use".** Another copy of the app is still running.
   Stop it, then run `npm run dev` again. The ports are 3001, 3002, 5173,
   5174, and 5175 (`npm run dev:ui`).
