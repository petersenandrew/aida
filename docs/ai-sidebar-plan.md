# AI Sidebar Plan

How the AI sidebar (`sidebar/`) decides what to show a nurse: it works out where the patient is in the discharge process, then generates UI components filled with chart facts that fit the activity tab the nurse has open. The pipeline, a stand-in model and the EHR hookup are built. The real indicators, component catalog and AI models come next. Update this doc when the pipeline changes.

## Framing

The capstone asks "what if we were Epic", so the sidebar is a native EHR feature with full tab awareness. It still lives in its own app so the EHR and sidebar can be built in parallel, meeting only at `@app/contracts`:

- the EHR's HTTP endpoints, which the sidebar server reads through `sidebar/server/src/ehrClient.ts`
- the tab-context message the EHR posts into the sidebar frame
- the open-source message the sidebar posts back to the EHR when a source link is clicked

`ehr/*` and `sidebar/*` never import from each other.

## Flow

```
EHR web :5173                 Sidebar web :5174                 Sidebar server :3002              EHR server :3001
─────────────                 ─────────────────                 ────────────────────              ────────────────
nurse switches tab
  │ postMessage
  │ {activity, subtab}
  └──────────────────────────▶ useNurseContext
                               useSidebarView
                                 │ POST /api/sidebar/patients/:id/view
                                 └──────────────────────────────▶ ehrClient ───── GET /api/ehr/… ──▶ chart
                                                                  toSnapshot
                                                                  assessDischargeStage  (cached until chart changes)
                                                                  composeView           (every tab switch)
                                 ◀──────────── SidebarView JSON ──┘
                               useModuleContent
                                 │ POST /api/sidebar/patients/:id/modules/:moduleId   (pinned, locked or added modules)
                                 └──────────────────────────────▶ composeModule
                               ModuleCard + GeneratedView render each module
```

1. `SidebarFrame.tsx` posts `{ type: 'aida:nurse-context', context: { activity, subtab } }` when the frame loads and whenever the center tab or sub-tab changes.
2. The sidebar web checks the message comes from the EHR page (`SIDEBAR_WEB_EHR_URL`), then calls `POST /api/sidebar/patients/:id/view` with `{ context, hidden }` (the modules the nurse removed from this tab).
3. The sidebar server pulls the chart, shrinks it to a snapshot, gets the discharge stage, and picks and fills modules for the current tab.
4. The sidebar web puts the nurse's locked and pinned modules on top, fetches any it doesn't have, and draws each module as a card.

## Step 1: workflow state (discharge stage)

Estimates where the patient is in discharge from the chart alone. Returns a stage, a confidence from 0 to 1, a one-line rationale, and each indicator with whether it was met and the evidence.

- **Stages:** `admission` (first day on the unit), `treatment` (treatment underway), `planning` (early discharge planning), `discharge` (discharge execution). Each has a definition in `stageDefinitions` that goes to the model, and a display label in `dischargeStageLabels` (contracts) for the sidebar's stage chip.
- **Indicators:** rule-based checks on the snapshot, listed in `dischargeIndicators` and ordered from early-stay to discharge signals: admission documentation still open, within 24 hours of admission, latest vitals in range, off IV medications, target discharge date set, discharge checklist started, discharge order signed, discharge checklist complete (with the remaining items as evidence).
- **Rule-based estimate:** `fallbackStage` takes the latest signal: a signed discharge order means `discharge`; a target discharge date or a discharge checklist means `planning`; open admission documentation or the first 24 hours means `admission`; anything else is `treatment`.
- **Model role:** the stage definitions, the rule-based estimate, the indicators and the snapshot go into the prompt. The model keeps the estimate unless the indicators or notes clearly say otherwise. It returns only the stage, a confidence percent and a rationale; the code attaches the indicators. Anchoring on the estimate and keeping the output small made `qwen2.5:3b` reliable.
- **Caching:** the stage depends only on the chart, so it's reused until chart data changes. Switching tabs doesn't recompute it.
- **Demo clock:** "now" is each patient's latest charted time, so results read the same on any day.

The demo has two patients, each seeded at all four stages (see `ehr/server/data/seed/patients/`). The EHR's patient lists have one list per stage; the classifier never sees the list, only the chart.

| Patient | "Now" | Stage | Deciding signals |
| --- | --- | --- | --- |
| anne-1 Anne Brooks, hip hemiarthroplasty | 10/27 18:30, 3 h after arriving from PACU | `admission` | Admission database open, admitted 22 h ago, cefazolin and correction insulin due, pathology pending |
| anne-2 | 10/29 14:00, POD 2 | `treatment` | Delirium overnight (resolved), Hgb 9.4, PT 40 ft, meds resumed; no target date or checklist |
| anne-3 | 10/30 15:00, POD 3 | `planning` | Target discharge 10/31, 16-item checklist created, DME and home health pending |
| anne-4 | 10/31 10:30, discharge morning | `discharge` | Discharge order signed 10:20; commode delivery, home health start, enoxaparin return demo, AVS still open |
| carl-1 Carl Davis, MRSA foot osteomyelitis | 10/28 21:30, 3 h on the unit | `admission` | Admission database open, sepsis on arrival, cultures pending, MRI preliminary, NPO for OR |
| carl-2 | 10/31 14:00, POD 2 | `treatment` | Bacteremia, vancomycin re-dosed, wound packing, margin pathology pending; no target date |
| carl-3 | 11/3 14:00, POD 5 | `planning` | Target discharge 11/5, 20-item checklist, home infusion authorization pending |
| carl-4 | 11/5 10:00, discharge morning | `discharge` | Discharge order signed 09:40; wife's teach-backs, wound supplies, ID lab order, MRSA handoff still open |

## Step 2: modules (compose view)

The sidebar is a stack of **modules**. Each module is one card on one part of the chart, such as "Medications due", "Vital trends" or "Note highlights", drawn as a component from the catalog. Modules have stable ids, which is what lets the nurse pin, lock and remove them (see [Module controls](#module-controls)).

- **Library:** `sidebar/server/src/modules.ts` lists 24 modules. Each has a title, a description, the EHR `pages` it belongs to, a one-line `summary` of what it would show right now, and a rule-based `build`.
- **Page first:** a module is *primary* on the pages it lists. The view leads with the open page's modules and adds at most two from elsewhere, only when the stage makes them urgent. On **Summary** every module counts as primary, so it pulls from the whole chart. The server enforces this whatever the model picks: it moves supplements after the page's own modules and tops up with page modules if the model chose too few.
- **Rules build most modules:** vitals, trends, labs, meds due, infusions, PRNs, orders, I&O, assessments, lines, checklists, readiness, follow-up and services, teaching and teach-back, allergies, problems, care team, worklist and home meds come straight from the chart, so their facts and citations are exact.
- **The model does the judgment:**
  1. `compose-view` picks and orders modules from their summaries. This is a small prompt of about 1,500 tokens.
  2. Each picked module marked `ai` gets its own call with a required schema:
     - `page-brief`: one or two sentences on what matters on this page, written from the page's rule-built facts.
     - `safety-alerts`: the model chooses and orders the rule-found concerns by number but never rewords them. A 7B model rewording them invented diagnoses.
     - `note-highlights`: quotes from notes that matter for this page, each with a one-line "why".

  Picking and writing are separate calls because small models skip optional fields: asked for both at once, they listed ids and wrote nothing. Every `ai` module falls back to its rule build if the call fails, and so does the whole view (`stub` runs on rules alone).
- **Catalog:** `sidebar/catalog/` holds the render shapes, one file per component: `note`, `fields`, `checklist`, `metrics`, `alerts`, `trend` (sparklines against the normal range), `timeline` (timed events, overdue flagged) and `noteExcerpt`. Every component carries its `module` id.
- **Rendering:** `GeneratedView.tsx` maps each component type to a renderer (`ModuleBody`). `ModuleCard.tsx` adds the card header and controls. A component with no renderer fails `npm run typecheck`.
- **Stage focus:** `stageFocus` in `composeView.ts` tells the picker what matters at each stage: safety, first doses and pending workup at `admission`; trends, PRN use and new findings during `treatment`; the checklist, unconfirmed services and teaching during `planning`; and open checklist items, teach-back, prescriptions and handoffs on `discharge` day. `stageModules` lists the same priorities as module ids, which the rule-based view (and the `stub` model) uses to order Summary and to add up to two modules from other pages.
- **Snapshot:** `snapshot.ts` keeps the compact chart the stage model reads, plus a `detail` section the modules use: vital and lab history, administrations with "overdue" worked out, PRN and home meds, 24-hour I&O, latest assessments, lines, care team, open worklist, pending results, follow-ups and services, teaching records and every note in full. The stage prompt leaves `detail` out.
- **Caching:** each composed view is kept per patient, tab and removed-module list, and reused while the chart and the stage it was built from are unchanged. Single modules (`POST .../modules/:moduleId`) are cached per patient and module, plus the tab for `ai` modules, which depend on it. Rule-built modules therefore look the same on every tab. Every response carries a `chartVersion` (a hash of the snapshot) so the sidebar knows when pinned modules need new content. The **Refresh** button sends `?refresh=true`, which skips the caches. Caches live in server memory and reset when the sidebar server restarts.

## Module controls

Each card has a header with the module's title and icon, and a tag naming the tab it comes from when it isn't about the open page. Its controls show on hover:

- **Pin:** keeps the module on top of this tab (activity and sub-tab), even when the view is recomposed.
- **Lock:** keeps the module on top of every tab.
- **Collapse:** click the title.
- **Remove (×):** takes it off this tab, with an **Undo** bar for six seconds. The next view for that tab is composed without it. Removing a locked module unlocks it.
- **Add module:** the button under the cards opens a picker of every module with something to show, the open page's first.

Order on screen: locked, then pinned, then added, then the view's own picks. A module appears once. Pinned, locked and added modules **keep their place but stay current**: `useModuleContent.ts` keeps the latest content of each, from views as they arrive or fetched one by one, and fetches again when `chartVersion` changes. The arrangement is saved per patient in the browser's `localStorage` (`useModuleLayout.ts`). It's a per-browser convenience, and it starts empty where storage is blocked.

**Freeze** (the snowflake button) stops the sidebar following the EHR. Tab changes and chart changes are ignored until the nurse clicks **Update now**, which loads the current tab and stays frozen, or **Unfreeze**. A source link sets a lighter pause, described under [Source links](#source-links).

**Note highlights** show a few quoted sentences per note, not the whole note. Each quote is checked on the server: one that isn't word for word in the note is replaced with the note's own assessment and plan (or its first two sentences), and the replacement is logged. **Read more** expands the full note in the card. **Open note** opens Notes in the EHR with that note selected.

## Source links

Every fact in the sidebar points to the chart record it came from, and clicking it opens that record's tab in the EHR.

1. **Ids in the snapshot:** every record in the snapshot keeps its chart id (`obs-1-041`, `ord-2-043`, `task-2-005`, `note-2-015`; the patient's own id stands for allergies, code status and isolation).
2. **Citations in the catalog:** every item, and every `note` card, has a required `sources` list (`sidebar/catalog/sources.ts`). The compose prompt asks for the ids of the records that directly state each fact.
3. **Checked on the server:** `sidebar/server/src/sources.ts` maps every chart record to its EHR location (vitals → Flowsheets › Vitals, labs → Results › Labs, inpatient meds and their doses → MAR by kind, home meds → Chart Review › Meds, orders → Orders › Active, or Signed & Held, tasks → Navigators › Discharge, notes → Notes, problems and the patient → Navigators › Admission, encounters → Chart Review › Encounters, I&O, assessments and lines → their Flowsheets tabs, reports → Chart Review by kind, worklist items → where the work is done, care team → Teams › Treatment Team). Cited ids that match no record are removed, and the view carries a `sources` map of the ones that resolved.
4. **Flagged, not hidden:** an item left with no valid source shows a red **no source** marker. The terminal and Debug panel list the bad ids. Rule-built modules always cite exact ids; flags now come only from model-written text such as the page brief.
5. **Opening a source:** each item shows one link per EHR place its records live in; hovering lists the records. Clicking posts `aida:open-source` (in `@app/contracts`) to the EHR, which switches the center pane to that activity and sub-tab (`openSource` in `EhrPage.tsx`). When the place holds exactly one record that can be selected (today: a note), the message carries its `recordId` and the EHR opens with it selected.
6. **Frozen while checking:** after a source link moves the EHR, the sidebar keeps showing the view it had instead of generating one for the source tab, with a "Paused on …" banner. It resumes when the nurse moves to any other tab or clicks **Update for this tab**.

Possible next feature: **select the cited record in every EHR tab.** `aida:open-source` carries a `recordId`, and Notes selects it (`RecordBrowser`'s `initialSelectedId`). Each other activity view needs the same change.

## Models

Use two models: a small one for workflow state and a fast, capable one for generating the UI. Both plug in through one provider-agnostic interface, so hosted or offline models can be swapped without touching the pipeline.

| Step | Job | Runs | Model fit |
| --- | --- | --- | --- |
| Discharge stage | Classify into a fixed set of stages from indicators | Only when the chart changes | Small model, hosted or offline (e.g. a 3B model through Ollama) |
| Compose view | Pick modules for the tab, then write the page brief, safety order and note highlights | Every tab switch not cached | `qwen2.5:7b` works; a 14B local model or Claude writes better briefs |

- **Interface:** `ModelClient` in `sidebar/server/src/model.ts` has one method, `generateObject({ task, system, prompt, schema, fallback })`.
- **Config:** `SIDEBAR_SERVER_STAGE_MODEL` and `SIDEBAR_SERVER_COMPOSE_MODEL`, each `stub` (offline rule-based fallback, the default) or `<provider>:<model id>`, e.g. `anthropic:claude-haiku-5-5`. Switching models is an `.env` change.
- **Hosted models:** run through the [AI SDK](https://ai-sdk.dev) (`generateText` with `Output.object`), which sends the zod schema as structured output. Providers are listed in a provider registry in `model.ts`: `anthropic` (keyed by `SIDEBAR_SERVER_ANTHROPIC_API_KEY`) and `ollama` (local models through Ollama's OpenAI-compatible endpoint at `SIDEBAR_SERVER_OLLAMA_URL`, e.g. `ollama:qwen2.5:3b-8k`). `.env.example` has a local and an online pair to switch between.
- **Adding a provider:** install its `@ai-sdk/*` package (e.g. `@ai-sdk/openai`) and add it to the registry. Every result is still validated against the step's schema.

## Where to make changes

| I want to… | Edit |
| --- | --- |
| Switch AI models | `.env` (`SIDEBAR_SERVER_STAGE_MODEL`, `SIDEBAR_SERVER_COMPOSE_MODEL`) |
| Add an AI provider | `sidebar/server/src/model.ts` (register it in the provider registry) |
| Change discharge indicators | `sidebar/server/src/dischargeStage.ts` |
| Change the stage list | `contracts/sidebar.ts` |
| Add a module | `sidebar/server/src/modules.ts` (an entry with its pages, summary and rule build; add `ai` if the model should write it) |
| Change which pages a module belongs to | `pages` on its entry in `sidebar/server/src/modules.ts` |
| Add a component type | `sidebar/catalog/components/` (schema, with `module` and `sources` on each fact), `sidebar/catalog/index.ts` (list it) and `sidebar/web/src/GeneratedView.tsx` (renderer, calling `cite`) |
| Change the module card or its controls | `sidebar/web/src/ModuleCard.tsx`, `useModuleLayout.ts` (pin, lock, remove, add) and `useModuleContent.ts` (keeping pinned modules current) |
| Change where a source link goes | `sidebar/server/src/sources.ts` (and give the record an `id` in `snapshot.ts`) |
| Change how the EHR opens a source | `contracts/index.ts` (`openSourceMessageSchema`) and `openSource` in `ehr/web/src/EhrPage.tsx` |
| Change what chart data the model sees | `sidebar/server/src/snapshot.ts` |
| Change the compose prompt or fallback | `sidebar/server/src/composeView.ts` (picking), and the `ai` part of a module in `modules.ts` (writing) |
| Change the tab context the EHR sends | `contracts/index.ts` and `ehr/web/src/SidebarFrame.tsx` |
| Change the API route | `sidebar/server/src/routes.ts` |

## Next steps

- [ ] Define the real discharge stages and indicators
- [x] Module library with page-first composition, and pin, lock, remove, add and freeze
- [ ] Review the module library and its page mapping with nurses
- [x] Split model config into stage and compose models
- [x] Add the first hosted model provider (Anthropic via the AI SDK)
- [x] Add an offline provider (Ollama)
- [x] Cache composed views by tab, with a refresh button
- [ ] Stream components so cards appear one at a time
- [x] Link every fact to its chart source and open it in the EHR
- [x] Select the cited note in Notes
- [ ] Select the cited record in the other EHR tabs

## Try it

```cmd
npm run dev
curl -X POST http://localhost:5174/api/sidebar/patients/anne-1/view -H "content-type: application/json" -d "{\"context\":{\"activity\":\"MAR\",\"subtab\":\"Scheduled\"}}"
```

`/view` now takes `{"context":{"activity":"MAR","subtab":"Scheduled"},"hidden":[]}`. A single module: `POST /api/sidebar/patients/carl-4/modules/note-highlights` with `{"context":{...}}`.

In the browser, open a patient, put the Sidebar in the compare pane, and switch center tabs. Each switch sends a new `/view` request and updates the sidebar.
