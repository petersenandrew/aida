# Aida EHR Demo

A mock EHR and an AI sidebar. The sidebar is the design team's aida component, hosted by the EHR
and filled by its own server, which reads the chart and runs the AI. They share a component
library and a set of data contracts.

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
    data/seed/                       Fictional patients (one timeline per patient) and practitioners
  web/              @app/ehr-web     EHR screens on :5173 (patient list, chart, compare pane)
sidebar/
  component/                         The design team's aida component (runtime JS, CSS, fonts, assets)
  catalog/          @app/sidebar-catalog The approved card templates, as the AI writes them
  server/           @app/sidebar-server  Sidebar API on :3002, where AI model calls go; also serves the component
    src/ehrClient.ts                 The only place the sidebar reads EHR data
docs/                                The sidebar Rules, the AI plan, reference notes (Epic UI layout)
```

### How the pieces talk to each other

```
 EHR web :5173 ──/api/ehr──▶ EHR server :3001 ──▶ SQLite (ehr/server/data/ehr.db)
    │                              ▲
    │ import aida component        │ HTTP + API token, validated with @app/contracts
    │ + /api/sidebar               │
    ▼                              │
 Sidebar server :3002 ─────────────┘ ──▶ (AI models)
```

- The **EHR** works on its own. You can browse patients, open charts and check
  off tasks. It imports the aida component from the sidebar server at runtime
  (`ehr/web/src/aida.tsx`) and gives it three slots: the aida tag in the compare
  pane's tab row, the logo launcher in the toolbar, and the panel in the compare
  pane. It tells the component the patient and open tab, opens source links,
  and writes checklist ticks.
- The **sidebar** never touches the EHR's code or database. Its server reads
  patient data from the EHR's HTTP API in `sidebar/server/src/ehrClient.ts`,
  and validates each response against `@app/contracts`. The EHR can change its
  internals freely as long as those responses keep their shape.
- The **Rules** for what the sidebar shows and how it behaves come from the
  design team: [docs/sidebar-rules.md](docs/sidebar-rules.md), with how this
  repo implements them at the top.
- The **compare pane** on the right of the chart is the EHR's own feature for
  pinning chart activities side by side. It isn't the AI sidebar; the sidebar
  opens inside it. It docks like an editor's side group: drag
  any tab between the center and the pane (a preview shows where it will land,
  and a marker where it slots into a tab row), drag its left edge to any width,
  and use `+` in either tab row to open a window there.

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
| Change the sidebar's look or interactions | `sidebar/component/` (the design team's runtime; mark changes `aida:`) |
| Build sidebar AI or data features | `sidebar/server/src/` |
| Switch AI models | `SIDEBAR_SERVER_STAGE_MODEL` / `SIDEBAR_SERVER_COMPOSE_MODEL` in `.env`, as `<provider>:<model id>` |
| Add an AI provider (hosted or offline) | Install its `@ai-sdk/*` package and register it in `sidebar/server/src/model.ts` |
| Change discharge indicators or stages | `sidebar/server/src/dischargeStage.ts` (stages in `contracts/sidebar.ts`) |
| Change the information needs the sidebar covers | `sidebar/server/src/research.ts` (the co-design Values from the Rules) |
| Change a card template's fields | `sidebar/catalog/components/`, `sidebar/server/src/payload.ts` and the component's renderer |
| Change where sidebar source links go | `sidebar/server/src/sources.ts` (see "Source links" in `docs/ai-sidebar-plan.md`) |

### How the sidebar decides what to show

1. The nurse opens aida from the logo in the toolbar. The EHR calls the component with the patient
   and the open tab, and again on every tab the nurse stays on for 300 ms (unless Freeze is on).
2. The component asks for its cards; the EHR sends that to `POST /api/sidebar/patients/:id/compose`
   with the tab, its information context (Discharge Navigation on Navigators › Discharge, Patient
   Overview elsewhere), the confirmed care stage and the nurse's locked and removed cards.
3. The sidebar server pulls the chart from the EHR API, shrinks it to a snapshot (`snapshot.ts`),
   classifies the care stage (`dischargeStage.ts`, cached until the chart changes), then has the
   model write about seven cards from the approved templates (`composeView.ts`), briefed with the
   co-design information needs for the context and the open tab (`research.ts`). Facts without a
   valid source are dropped, and the cards go back in the component's data contract (`payload.ts`)
   after progress lines the component shows while it waits.
4. Both AI steps go through `ModelClient` in `model.ts`, each with its own model. The default
   `stub` model returns rule-built cards, so everything runs offline. For the views recorded in
   `sidebar/server/recordings/compose-views.json` it replays Claude's recorded cards instead; see
   [Recorded views](#recorded-views).

See [docs/ai-sidebar-plan.md](docs/ai-sidebar-plan.md) for the whole pipeline.

## Requirements

- Node.js 22.13 or newer (the built-in `node:sqlite` module needs no flag from 22.13)
- npm

On macOS, install Node.js with [Homebrew](https://brew.sh/) (`brew install node`) or
from [nodejs.org](https://nodejs.org/). Windows users can install Node.js from
[nodejs.org](https://nodejs.org/).

```cmd
node --version
```

## First run on a new computer

From the repository root, in Command Prompt (`cmd.exe`) on Windows:

```cmd
npm ci
copy .env.example .env
npm run seed
npm run dev
```

On macOS, run the equivalent commands in Terminal:

```bash
npm ci
cp .env.example .env
npm run seed
npm run dev
```

Then open <http://localhost:5173>, open a patient, and click the aida logo at
the top right to open the sidebar.

`npm run seed` creates `ehr/server/data/ehr.db` from the committed seed files. Each patient's stay is written once as a timeline (`ehr/server/data/seed/patients/*.ts`). The demo has two patients, `anne` and `carl`, seeded at the first discharge stage. The **Stage** menu in the top bar moves the open patient to another stage: only the records that differ between the two stages are added, changed or removed, and record ids are the same at every stage, so the sidebar sees the chart change the way it would in a real EHR. Reloading the page, or the **Reset** button next to Demo, puts both patients back at their first stage as seeded. To change a patient, edit the timeline: records carry the times they were ordered, charted, resulted or completed, and `ehr/server/db/timeline.ts` works out what each stage shows.
The database is a generated local file. Don't commit it.

### Configure `.env`

Keep `.env` at the repository root. All three apps read it. Each setting is
named after the app that reads it (`EHR_SERVER_`, `EHR_WEB_`, `SIDEBAR_SERVER_`).
The `EHR_WEB_` settings are bundled into the browser. Use the same value for all
three token settings:

```env
EHR_SERVER_PORT=3001
EHR_SERVER_API_TOKEN=local-demo-token
EHR_SERVER_PRACTITIONER_ID=nurse-a
EHR_WEB_API_TOKEN=local-demo-token
EHR_WEB_SIDEBAR_URL=http://localhost:3002
SIDEBAR_SERVER_PORT=3002
SIDEBAR_SERVER_EHR_URL=http://127.0.0.1:3001
SIDEBAR_SERVER_EHR_TOKEN=local-demo-token
SIDEBAR_SERVER_EHR_WEB_URL=http://localhost:5173
SIDEBAR_SERVER_STAGE_MODEL=stub
SIDEBAR_SERVER_COMPOSE_MODEL=stub
SIDEBAR_SERVER_ANTHROPIC_API_KEY=
SIDEBAR_SERVER_OLLAMA_URL=http://127.0.0.1:11434/v1
```

The token is only for the local demo. Do not commit `.env`. Every setting
except the three tokens has a default. To use real AI models, see [AI models](#ai-models).

## AI models

The sidebar uses two models (see [docs/ai-sidebar-plan.md](docs/ai-sidebar-plan.md)):

- `SIDEBAR_SERVER_STAGE_MODEL`, a small model that works out the discharge stage. It reruns only when the chart changes.
- `SIDEBAR_SERVER_COMPOSE_MODEL`, a more capable model that writes the sidebar's cards. It runs on every tab switch.

Each is set to one of three kinds of value:

| Value | Runs | Cost |
| --- | --- | --- |
| `stub` (default) | Rule-based fallback, no AI | Free, offline |
| `ollama:<model>` | A local model through Ollama | Free, offline |
| `anthropic:<model>` | Claude through the Anthropic API | Pay per use |

### Recorded views

The stub and demo mode replay a real model's cards for a few views: Anne Brooks at every stage
(`anne` at each stage), on Summary and on Navigators › Discharge, at the stage the rules
detect. Every other view is rule-built. Removing or locking cards still works on a recorded view,
and its cards are checked against the chart like a live answer. To record them again, for example
after changing the seed data or the prompt, run the EHR server, set `SIDEBAR_SERVER_COMPOSE_MODEL`
to a Claude model in `.env`, and run `npm run record-views -w @app/sidebar-server`. The views it
records are listed at the top of `sidebar/server/scripts/recordViews.ts`; it moves each patient through every stage and leaves them at the first.

To switch, change the two lines in `.env` and restart `npm run dev`. The sidebar server prints
the models it's using at startup:

```
Sidebar models: stage=ollama:qwen2.5:3b-8k compose=ollama:qwen2.5:7b-8k
```

`.env.example` has each pair ready to uncomment. You can also mix them, for example a local stage
model with Claude for composing.

### Seeing what the models do

The `sidebar-api` output in the `npm run dev` terminal prints one line per pipeline step:

```
[anne MAR / Scheduled] discharge-stage · ollama:qwen2.5:3b-8k · 1518 ms · 4156→155 tokens
[anne MAR / Scheduled] compose-view · ollama:qwen2.5:7b-32k · 9370 ms · 27410→1044 tokens
[anne Notes / All Notes] discharge-stage · stub · cached
```

Failed steps are printed with the error and, when the model's output didn't match the schema,
the raw text it returned. Facts dropped for citing records that aren't in the chart are listed too.

For more detail, set `SIDEBAR_SERVER_DEBUG=true` in `.env` and restart: each API response then
carries every step's system prompt, full prompt (the chart snapshot the model was given) and output.
Turn it off for demos.

### Running offline with Ollama

1. Install [Ollama](https://ollama.com). On macOS, open the downloaded
   application and allow it to run in the background. On Windows, start Ollama
   from the Start menu. Typing `ollama` by itself only prints help.
2. Download the models. On Windows, open a new Command Prompt so `ollama` is on
   the PATH. On macOS, run the commands in Terminal:

   ```cmd
   ollama pull qwen2.5:3b
   ollama pull qwen2.5:7b
   ```

   That's about 7 GB in total. Check they work with `ollama list` and `ollama run qwen2.5:3b "say hi"`.
3. Create copies of the models with an 8192-token context. They reuse the downloaded weights, so
   they take almost no extra disk space:

   ```cmd
   echo FROM qwen2.5:3b > Modelfile
   echo PARAMETER num_ctx 8192 >> Modelfile
   ollama create qwen2.5:3b-8k -f Modelfile
   echo FROM qwen2.5:7b > Modelfile
   echo PARAMETER num_ctx 32768 >> Modelfile
   ollama create qwen2.5:7b-32k -f Modelfile
   del Modelfile
   ```

   On macOS, use `printf` and `rm` instead:

   ```bash
   printf "FROM qwen2.5:3b\nPARAMETER num_ctx 8192\n" > Modelfile
   ollama create qwen2.5:3b-8k -f Modelfile
   printf "FROM qwen2.5:7b\nPARAMETER num_ctx 32768\n" > Modelfile
   ollama create qwen2.5:7b-32k -f Modelfile
   rm Modelfile
   ```

4. Set the models in `.env`:

   ```env
   SIDEBAR_SERVER_STAGE_MODEL=ollama:qwen2.5:3b-8k
   SIDEBAR_SERVER_COMPOSE_MODEL=ollama:qwen2.5:7b-32k
   ```

5. Restart `npm run dev`, open a patient and switch tabs. The first request can take 10–30 seconds
   while the model loads into memory. Later ones are faster.

Any model you've pulled works as `ollama:<name>`. The compose step is one large call: the model reads
the chart (about 27,000 tokens) and writes every card, so it needs a 32k context and is slow
locally (about 30 seconds per view with `qwen2.5:7b-32k` on a 12 GB GPU). A 7B model picks sensible
cards but often cites record ids that don't exist; the sidebar drops those facts. Use Claude for
demos. For a better local model, use a 14B (about 9 GB, slower still when it doesn't fit
in GPU memory):

```cmd
ollama pull qwen2.5:14b
echo FROM qwen2.5:14b > Modelfile
echo PARAMETER num_ctx 32768 >> Modelfile
ollama create qwen2.5:14b-32k -f Modelfile
del Modelfile
```

Then set `SIDEBAR_SERVER_COMPOSE_MODEL=ollama:qwen2.5:14b-32k`. If Ollama runs on another machine, set
`SIDEBAR_SERVER_OLLAMA_URL`.

#### How the sidebar uses Ollama

- **The app never starts Ollama.** The sidebar server only sends HTTP requests to
  `SIDEBAR_SERVER_OLLAMA_URL` when a model is called. It doesn't check for Ollama at startup, so if
  Ollama isn't running you'll find out on the first request (see [Troubleshooting](#troubleshooting)).
- **Ollama loads models on demand** and runs one copy of each model, shared by every patient and
  tab. A different patient is just a different prompt; nothing carries over between calls.
- **Models stay in VRAM for 5 minutes after their last use,** so the next request is fast. That's
  Ollama's default, not a leak. Free it right away with `ollama stop <model>`, or set the Windows
  environment variable `OLLAMA_KEEP_ALIVE` (e.g. `1m`, or `0` to unload after every request) and
  restart Ollama. `ollama ps` shows what's loaded.
- **Set the context length in the model.** The `-8k` and `-32k` models above set it themselves,
  because the endpoint the sidebar uses can't set it per request. `ollama ps` shows each loaded
  model's context. The discharge-stage prompt is about 6,000 tokens; the compose prompt about 27,000
  (the chart with the newest notes in full), and the answer shares the same window. At smaller sizes
  the prompt is cut off. The token counts in the terminal show if that's happening.
- **The sidebar waits until the nurse stays on a tab for 300 ms,** and a tab change while cards
  are being written waits for them, so quick tab switching doesn't queue up work in Ollama.

### Running online with Claude

A Claude Pro subscription doesn't include API access. The API is billed separately.

1. Sign in at [console.anthropic.com](https://console.anthropic.com), add credit, and create a key under API Keys.
2. Set the key and models in `.env`:

   ```env
   SIDEBAR_SERVER_ANTHROPIC_API_KEY=sk-ant-...
   SIDEBAR_SERVER_STAGE_MODEL=anthropic:claude-haiku-5-5
   SIDEBAR_SERVER_COMPOSE_MODEL=anthropic:claude-sonnet-5-5
   ```

3. Restart `npm run dev`.

To keep testing costs down, use `anthropic:claude-haiku-5-5` for both steps.

## Commands

```cmd
:: Run everything (EHR + sidebar, servers + screens)
npm run dev

:: Run one side on its own (the EHR shows aida only while the sidebar server runs)
npm run dev:ehr
npm run dev:sidebar

:: Preview the shared component library
npm run dev:ui

:: Rebuild the local database from seed data
npm run seed

:: Type check every package
npm run typecheck

:: Production build of the EHR screens, then serve the EHR and the sidebar
npm run build
npm start
```

When you run `npm start`, the EHR is at <http://localhost:3001> and the sidebar
server at <http://localhost:3002>. Set `SIDEBAR_SERVER_EHR_WEB_URL=http://localhost:3001`
so the sidebar server accepts requests from the built EHR page.

## Verify the app

While `npm run dev` is running, these should respond:

```cmd
curl http://localhost:3001/api/ehr/health
curl http://localhost:3002/api/sidebar/health
curl http://localhost:3002/api/sidebar/patients/anne/context
curl -N -X POST http://localhost:3002/api/sidebar/patients/anne/compose -H "content-type: application/json" -d "{\"context\":\"overview\",\"tab\":{\"activity\":\"MAR\",\"subtab\":\"Scheduled\"}}"
```

The first two return `{"side":"ehr","ok":true}` and
`{"side":"sidebar","ok":true}`. The third returns anne's chart, which proves
the sidebar can read the EHR. The fourth streams progress lines, then the
sidebar's cards for a nurse on the MAR, in the aida component's data contract.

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
   and 5175 (`npm run dev:ui`).

4. **The sidebar shows an error after switching models.** Read the `sidebar-api` output in the
   terminal running `npm run dev`:
   - `connection refused` on port 11434: Ollama isn't running. Start the Ollama
     application on macOS, or start it from the Start menu on Windows.
   - A model "not found" error from Ollama: the model named in `.env` isn't installed. Check with
     `ollama list`. `-8k` models can't be pulled, so create them as in
     [Running offline with Ollama](#running-offline-with-ollama).
   - A schema or validation error: the model returned output that didn't match the component
     schema. Try a bigger model for `SIDEBAR_SERVER_COMPOSE_MODEL`.
   - An authentication error from Anthropic: check `SIDEBAR_SERVER_ANTHROPIC_API_KEY`.
   - `sidebar-api` exits at startup with `No such provider` or `Invalid languageModel id`: the
     model value must be `stub`, `ollama:<model>` or `anthropic:<model>`.
