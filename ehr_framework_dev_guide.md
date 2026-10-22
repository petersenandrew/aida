# Bare-Bones Framework: EHR and Sidebar Sides

Oct 21, 2026 · @A

## The idea

The project is two independent sides, `ehr` and `sidebar`. Each has a backend half (`api`) and a frontend half (`ui`). Two thin files, `server/src/main.ts` and `web/src/App.tsx`, are the only places that know both sides exist.

- **ehr:** the mock chart and its patient data. It knows nothing about the sidebar.
- **sidebar:** the AI-driven panel. Later it reads patient data from the ehr side through a narrow interface, never from the ehr's files or database.
- **server and web:** wiring only. The server mounts two routers, and the web app shows two pages side by side.
- **shared:** code both sides use. It starts empty, and the data schemas land here later.

Every page is blank on purpose. The goal is something that runs end to end and shows both sides, so each thing you add afterward has an obvious home.

## EHR design reference

The EHR screens follow the layout in `epic_ehr_ui_layout.md`, which holds the team's notes on Epic's UI. This doc does not repeat that file, and I could not open it in this session, so its contents are not summarized here.

- **Use it for:** the top bar, the patient list, the chart sections and how they are arranged.
- **When it disagrees with other docs:** the layout file wins over the layout described in `ehr-initial-build.md`.
- **When building the screens (step 5 below):** give the coding assistant both this doc and the layout file.
- **The sidebar is separate:** the layout file governs the EHR side only. The sidebar's look comes from the designer and the shared design tokens.

## Folder structure

One repo, five npm workspace packages. Only `ehr` and `sidebar` hold real features.

```
ehr-sidebar/
  package.json          # workspaces + scripts (dev, build, start, typecheck)
  tsconfig.json         # one TypeScript config for everything
  .gitignore
  .env.example          # PORT=3001
  shared/               # code both sides use (empty for now)
    index.ts
  ehr/                  # SIDE 1: the mock EHR
    package.json        # exports ./api and ./ui
    api/index.ts        # Express router, mounted at /api/ehr
    ui/EhrPage.tsx      # blank chart page
    data/, scripts/     # added later: database and fictitious data (see Storage)
    ui/index.ts
  sidebar/              # SIDE 2: the AI sidebar
    package.json        # exports ./api and ./ui
    api/index.ts        # Express router, mounted at /api/sidebar
    ui/SidebarPage.tsx  # blank sidebar panel
    ui/index.ts
  server/               # wiring only: one Express app
    package.json
    src/main.ts
  web/                  # wiring only: one Vite + React app
    package.json
    vite.config.ts
    index.html
    src/main.tsx, App.tsx, styles.css, vite-env.d.ts
```

## Rules that keep the sides separate

These rules are what keep a change on one side from rewriting the other.

| Folder | May import | May not import |
| --- | --- | --- |
| `ehr/` | `shared/`, its own files | anything in `sidebar/` |
| `sidebar/` | `shared/`, its own files | anything in `ehr/`, including its database or files |
| `shared/` | nothing from this repo | `ehr/`, `sidebar/` |
| `server/` | `ehr/api`, `sidebar/api` | logic of its own (wiring only) |
| `web/` | `ehr/ui`, `sidebar/ui` | logic of its own (layout only) |

- **How the sidebar gets patient data:** over a narrow read-only interface that the ehr side exposes. The first version can be an in-process function call; it can become an HTTP call later without changing the sidebar.
- **Where a new feature goes:** in the side it belongs to. If both sides need it, it goes in `shared/`.
- **What `server` and `web` are for:** they are the only files that name both sides. If one of them grows logic, that logic belongs in a side.
- **Later:** ESLint import-restriction rules can enforce this table automatically.

## Root files

`package.json` declares the five workspaces and the four scripts you will use. `npm install` later adds the `devDependencies` (see Setup and run).

```json
{
  "name": "ehr-sidebar",
  "private": true,
  "type": "module",
  "engines": { "node": ">=22.5" },
  "workspaces": ["shared", "ehr", "sidebar", "server", "web"],
  "scripts": {
    "dev": "concurrently -n server,web -c blue,green \"npm run dev -w @app/server\" \"npm run dev -w @app/web\"",
    "build": "npm run build -w @app/web",
    "start": "npm run start -w @app/server",
    "typecheck": "tsc --noEmit"
  }
}
```

`tsconfig.json` is one config for every folder:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "lib": ["ES2023", "DOM", "DOM.Iterable"],
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "isolatedModules": true,
    "esModuleInterop": true,
    "resolveJsonModule": true,
    "types": ["node"]
  },
  "include": ["shared", "ehr", "sidebar", "server", "web"],
  "exclude": ["**/node_modules", "**/dist"]
}
```

`.gitignore` holds `node_modules`, `dist`, `.env` and `*.db`, one per line. `.env.example` holds `PORT=3001`.

## The two sides

Both sides have the same shape: a `package.json` that exposes `./api` and `./ui`, a backend router, and a blank page. The `exports` field is what lets `server` and `web` import them by name (`@app/ehr/api`, `@app/ehr/ui`).

`ehr/package.json` (the sidebar's is identical except for the name `@app/sidebar`):

```json
{
  "name": "@app/ehr",
  "private": true,
  "type": "module",
  "exports": {
    "./api": "./api/index.ts",
    "./ui": "./ui/index.ts"
  }
}
```

`ehr/api/index.ts`, the backend half. Patient data routes go here later:

```ts
import { Router } from 'express';

export const ehrRouter = Router();

ehrRouter.get('/health', (_req, res) => {
  res.json({ side: 'ehr', ok: true });
});
```

`ehr/ui/index.ts` and `ehr/ui/EhrPage.tsx`, the frontend half. The mock chart goes here later:

```tsx
// ehr/ui/index.ts
export { EhrPage } from './EhrPage';

// ehr/ui/EhrPage.tsx
export function EhrPage() {
  return (
    <main className="ehr">
      <h1>EHR</h1>
      <p>Blank page. The mock chart goes here.</p>
    </main>
  );
}
```

The sidebar side is the same three files with the names swapped:

```ts
// sidebar/api/index.ts
import { Router } from 'express';

export const sidebarRouter = Router();

sidebarRouter.get('/health', (_req, res) => {
  res.json({ side: 'sidebar', ok: true });
});
```

```tsx
// sidebar/ui/index.ts
export { SidebarPage } from './SidebarPage';

// sidebar/ui/SidebarPage.tsx
export function SidebarPage() {
  return (
    <aside className="sidebar">
      <h2>Sidebar</h2>
      <p>Blank page. The AI-generated UI goes here.</p>
    </aside>
  );
}
```

`shared/package.json` is `{ "name": "@app/shared", "private": true, "type": "module", "exports": { ".": "./index.ts" } }`, and `shared/index.ts` is just `export {};`.

## The wiring

The server and the web app are the only files that import both sides, and they do nothing else.

`server/package.json` scripts are `"dev": "tsx watch src/main.ts"` and `"start": "tsx src/main.ts"`, and its name is `@app/server`. `server/src/main.ts`:

```ts
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { ehrRouter } from '@app/ehr/api';
import { sidebarRouter } from '@app/sidebar/api';

const app = express();
app.use(express.json());

app.use('/api/ehr', ehrRouter);
app.use('/api/sidebar', sidebarRouter);

// Production: serve the built frontend (run `npm run build` first).
const here = path.dirname(fileURLToPath(import.meta.url));
app.use(express.static(path.resolve(here, '../../web/dist')));

const port = Number(process.env.PORT ?? 3001);
app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});
```

`web/package.json` is named `@app/web` with scripts `"dev": "vite"` and `"build": "vite build"`. `web/vite.config.ts` forwards API calls to the server in development:

```ts
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:3001' },
  },
});
```

`web/index.html` is the standard Vite page: a `<div id="root">` and `<script type="module" src="/src/main.tsx">`, with the title "EHR + Sidebar". `web/src/vite-env.d.ts` is one line: `/// <reference types="vite/client" />`.

`web/src/main.tsx`:

```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

`web/src/App.tsx` is the layout and the only frontend file that names both sides:

```tsx
import { EhrPage } from '@app/ehr/ui';
import { SidebarPage } from '@app/sidebar/ui';

export function App() {
  return (
    <div className="layout">
      <EhrPage />
      <SidebarPage />
    </div>
  );
}
```

`web/src/styles.css`:

```css
body { margin: 0; font-family: system-ui, sans-serif; }
.layout { display: flex; min-height: 100vh; }
.ehr { flex: 1; padding: 24px; }
.sidebar { width: 360px; padding: 24px; border-left: 1px solid #d0d0d0; background: #f6f6f6; }
```

## Storage

The ehr side owns all patient data. It lives in one SQLite file that only the ehr side opens, and the sidebar reads it through the ehr's read interface instead.

- **Engine:** Node's built-in `node:sqlite` with plain SQL, so there is nothing extra to install. It needs Node 22.5 or newer.
- **File:** `data/ehr.db` inside the `ehr` folder, with the path set by `DB_PATH` in `.env`. It is gitignored, so each person builds their own from the seed data.
- **Tables:** one per resource: practitioner, patient, encounter, assignment, observation, condition, medication, note, order and task (the discharge checklist). Nested values such as a patient's name or an observation's code are stored as JSON text columns. Everything else is a normal column.
- **One door:** all reads and writes go through a repo file behind an `EhrRepo` interface. Every method returns a Promise, even though `node:sqlite` is synchronous, so swapping the store later changes one file.
- **Writes:** one write path exists, which is ticking or un-ticking a discharge checklist item. It records who did it and when. Everything else is read-only.
- **Reset:** `npm run seed` deletes the database file, recreates the tables and reloads the seed data, so every demo can start from the same state.
- **Not decided yet:** where the sidebar's cache lives later. It should sit in the sidebar's own table or file, never in the ehr tables.

Where the pieces go inside `ehr/`:

```
ehr/
  api/
    index.ts            # routes (already exists)
    repo.ts             # EhrRepo interface
    repo.sqlite.ts      # node:sqlite implementation
    schema.sql          # table definitions
  data/
    seed/               # fictitious patients, as JSON (see below)
    ehr.db              # generated, gitignored
  scripts/
    seed.ts             # rebuilds ehr.db from data/seed
```

## Fictitious data

All patient data is invented. Never use a real patient's data, because the sidebar sends chart context to a hosted AI model.

- **How it is made:** you design each scenario by hand, then have an AI draft the labs, vitals and notes for it. You review the draft for clinical consistency before it goes in. Synthea exports and fully AI-generated charts were passed over because they are noisy or inconsistent.
- **Where it lives:** `ehr/data/seed/` holds `practitioners.json` and one file per patient, such as `patients/pt-001.json`. A patient file contains that patient and all of their records.
- **Shape:** FHIR-style names, simplified. IDs are short and readable (`pt-001`, `nurse-a`, `obs-014`), timestamps are ISO 8601 UTC, and every record someone creates carries who did it (`authorId` or `performerId`). The sidebar's "have you worked with this patient before" logic depends on that.
- **Checked on load:** the seed script parses every record with the shared Zod schemas and stops with an error on any invalid record, so bad data never reaches the database.
- **Size:** start with 2 patients to prove the shapes, then grow to 4 to 6, including one hard case.
- **People:** one physician and three nurses with different histories, so the sidebar can later behave differently for each.

| Persona | History with the patient |
| --- | --- |
| Nurse A | Cared for the patient earlier on the current shift |
| Nurse B | Cared for the patient two days ago, not since |
| Nurse C | Has never been assigned to the patient |

Each patient needs at least:

- one encounter and the assignments that match the nurse histories above
- 8 observations over time, some outside their reference range
- 2 to 3 conditions and 3 to 5 medications
- 3 notes from different authors at different times
- a discharge checklist, which may be empty or all pending if there is no discharge order

One observation record shows the style:

```json
{
  "id": "obs-014",
  "patientId": "pt-001",
  "category": "laboratory",
  "code": { "code": "creatinine", "display": "Creatinine" },
  "value": 1.8,
  "unit": "mg/dL",
  "referenceRange": { "low": 0.6, "high": 1.3 },
  "effectiveAt": "2026-10-20T14:30:00Z",
  "performerId": "nurse-a"
}
```

**Placeholder scenarios** until the team's designed ones replace them:

| Patient | Outline |
| --- | --- |
| Patient A | Older adult, day 3 of a heart failure admission, active conditions and medications, a rising creatinine across several labs, nursing notes from Nurse A and Nurse B, no discharge order |
| Patient B | Post-operative day 2, discharge order placed today, a 6-item checklist with 3 done, a recent note from a different nurse |

Timestamps are absolute for now. When the sidebar's same-shift logic is built, switch to relative timestamps or a frozen demo clock so demos do not go stale.

## Setup and run

Create the files above, then run these once from the repo root. npm picks the current versions, so the `package.json` files fill in their own `devDependencies` and `dependencies`.

```
npm install -D typescript tsx concurrently @types/node @types/react @types/react-dom @types/express
npm install -w @app/web react react-dom
npm install -D -w @app/web vite @vitejs/plugin-react
npm install -w @app/server express
```

| Command | What it does | What you should see |
| --- | --- | --- |
| `npm run dev` | Runs the server and Vite together | Open http://localhost:5173: "EHR" on the left, a gray "Sidebar" panel on the right |
| Open `/api/ehr/health` | Checks the ehr backend through the proxy | `{"side":"ehr","ok":true}`; `/api/sidebar/health` returns the sidebar's version |
| `npm run typecheck` | Type-checks every folder | No output means no errors |
| `npm run build`, then `npm start` | Builds the page and serves everything from one process | The same page at http://localhost:3001 |

## Add things in this order

Each step is small, lives in one folder, and leaves the app running. This follows the stack you decided on and the NOW/STUB/LATER plan in `ehr-initial-build.md`.

1. **Confirm the blank framework runs.** `npm run dev` shows both pages, and both health routes answer. Commit.
2. **Shared schemas.** Add the Zod schemas for practitioner, patient, observation and checklist task to `shared/`. Nothing else changes.
3. **EHR data layer.** In `ehr/`, add the SQLite repo, the seed script and two patients. Check it with a test or a script before any screen uses it.
4. **EHR routes.** Replace the health route in `ehr/api` with patient read routes and the checklist PATCH, validated with the shared schemas.
5. **EHR screens.** In `web/`, add React Router and TanStack Query, then build the patient list and chart, following the layout in epic\_ehr\_ui\_layout.md, in `ehr/ui`. Tailwind and shadcn/ui arrive here.
6. **Sidebar slot and read interface.** In `ehr/`, add the narrow read-only interface. In `sidebar/ui`, show the current nurse and patient so the layout is proven.
7. **Sidebar pipeline.** In `sidebar/api`, add the AI call, the catalog, the cache and the fallback chain, one piece at a time.
8. **Tooling.** Add Vitest, ESLint import rules and Prettier once there is code to protect. Do not wait until the end.

If a step starts needing code from both sides, stop and ask where it belongs.

## Caveats

Nothing in this doc has been run yet: I drafted the files but the install and run steps were not completed, so expect to fix small things on the first try.

- **Versions:** npm installs the current versions. My draft resolved to TypeScript 7 and Node types 26. If `npm run typecheck` fails on the config, pin TypeScript to a 5.x release and retry.
- **Imports across folders:** `server` and `web` import `@app/ehr/...` and `@app/sidebar/...` through npm workspace links. If an import is not found, check that `npm install` ran at the repo root and that `node_modules/@app/` exists.
- **Node:** the blank framework runs on any current Node, but `node:sqlite` (step 3 above) needs 22.5 or newer, with 24 preferred.
- **Different from the earlier build plan:** `ehr-initial-build.md` used `apps/server` and `apps/web` with `/api/ehr` and `/api/sidebar` route groups. This framework keeps the same routes and rules but splits the code into two side folders instead. Pick one layout before step 2, then update the build plan to match.
- **Not included yet:** React Router, TanStack Query, Tailwind and shadcn/ui, Zod, Vitest, ESLint, Prettier and `AGENTS.md`. They arrive in the build-up order above.
