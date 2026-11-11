# AI Sidebar Plan

How the AI sidebar (`sidebar/`) decides what to show a nurse: it works out where the patient is in the discharge process, then has a model generate the sidebar's modules from the chart, briefed with what nurses told us in co-design about the tab they have open. The pipeline, a stand-in model and the EHR hookup are built. The real indicators, component catalog and AI models come next. Update this doc when the pipeline changes.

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
                               AskModule
                                 │ POST /api/sidebar/patients/:id/modules   ("ask for a module" in the nurse's words)
                                 └──────────────────────────────▶ composeModule
                               ModuleCard + GeneratedView render each module
```

1. `SidebarFrame.tsx` posts `{ type: 'aida:nurse-context', context: { activity, subtab } }` when the frame loads and whenever the center tab or sub-tab changes.
2. The sidebar web checks the message comes from the EHR page (`SIDEBAR_WEB_EHR_URL`), then calls `POST /api/sidebar/patients/:id/view` with `{ context, hidden, kept }`: the modules the nurse removed from this tab, and the ones they locked or pinned.
3. The sidebar server pulls the chart, shrinks it to a snapshot, gets the discharge stage, and has the model generate the modules for the current tab, regenerating the kept ones from current data.
4. The sidebar web puts the locked and pinned modules on top and draws each module as a card.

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

## Step 2: generated modules (compose view)

The sidebar is a stack of **modules**, and the model generates all of them. Nothing fixes what a module is about: the model decides which questions this nurse has right now, picks a component for each answer, and fills it from the chart. The only fixed part is the component catalog.

- **Catalog:** `sidebar/catalog/` holds the shapes, one file per component, following the design team's component library: `infoRow` (a label with a value, an optional second field and a status dot), `textBlock` (short paragraphs, each linking to its source; an "updates" summary clears a line once the nurse follows its link), `list`, `metricGrid` (key values as tiles two to a row; a tile expands into a chart of its readings), `checklist` (with a progress ring; the nurse can tick items off in the sidebar only), `tracker` (steps done, current or pending) and `calendar` (a week of days with the selected day's events). Every component sits in the same card (`module.ts`): a `category` that sets its color, a `title`, an optional status pill, and its `items`. It also carries a `module` id (a kebab-case slug the model writes) and an `about`: the question it answers, so it can be regenerated later. Items can be flagged `changed`, which highlights them in yellow (see **New to this nurse** below).
- **A plan, then one call per module:** writing every module in one answer took as long as all of its output (about 10 s on Sonnet), so `composeView.ts` splits it. Every call sends, in this order: a system prompt that is the same for every patient, tab and call (how to write modules, each component's exact JSON shape, the rules, an example); the chart (`chartForPrompt` in `snapshot.ts`, about 30–36k tokens: recent vitals and labs, reports, medications, open and recent orders, the checklist with its counts, services, teaching, and the newest note per author plus any from the last 48 hours in full); then the brief for the open tab and the stage, and what this call should write. The `plan-view` call answers with one short line per module (type, id, category, title, about), given the nurse's kept and removed modules. Each line starts a `module:<id>` call the moment it streams in, which writes that module's content only (the server sets id, title and about from the plan), so the modules are written side by side. Kept modules get their own calls once the plan starts answering. On a single-GPU Ollama the calls mostly run one after another, so this is no faster there.
- **The stage doesn't hold up the view:** compose starts at once with the rules' discharge stage while the stage model judges it. Modules are held back until the stage arrives; if the model disagrees with the rules, that compose is stopped and redone with the model's stage (`composeWhileAssessing` in `routes.ts`).
- **Plain JSON, checked per module:** the model answers in plain JSON, not schema-constrained output. Anthropic compiles a structured-output schema into a grammar, and the union of every component is too large for it ("The compiled grammar is too large"). Each module is then checked against the catalog on its own, so a malformed one is dropped and logged instead of failing the view. An answer that isn't valid JSON is asked for once more, unless items of it had already streamed: then those are kept.
- **Caching and effort:** the system prompt and chart are marked for Anthropic's prompt cache, so the plan and module calls of a view, and switching tabs on the same patient, re-read about 97% of the input from cache. The calls run at `low` effort; the tab brief already says what to build, and medium effort or thinking turned off measured no faster.
- **Tab brief:** `researchBrief()` in `research.ts` tells the model the nurse's task on the open tab and what to build for it (`tabTasks`): Summary leads with "Key points" and the numbers that matter today; Navigators › Discharge with the discharge order, checklist progress and the checklist itself; Notes with the notes that matter quoted, the numbers they hinge on and plan changes by author; the MAR with doses due and checks before dosing; and so on for every tab. Only Summary and the discharge navigator show discharge progress. The co-design ratings and quotes informed these tasks but aren't sent to the model; they only rank the offline fallback.
- **Streaming:** `POST .../view?stream=1` answers with one JSON line per module as soon as the model has written it and it passes the checks, then the finished view (`viewStreamEventSchema` in contracts). The model client streams the answer and hands over each element of the `modules` array as it closes (`arrayItems` in `model.ts`). The sidebar shows modules as they arrive; until the first does, the previous tab's cards stay faded. With `claude-sonnet-5-5` the first tile shows in about 1.2–2 seconds on a tab switch and the whole view in about 7–9.
- **New to this nurse:** the server, not the model, marks a fact new: when a record it cites was charted after the chart time the nurse had already seen (`markNew` and `recordTimes` in `sources.ts`). The sidebar keeps that time per patient in `localStorage` and sends it as `seenThrough`. The first time a patient is opened nothing is new; after that, anything charted while the nurse works or since their last session is.
- **Checked on the server:** `checkModules` makes ids unique and gives each metric tile the chart's own earlier readings for the observation it cites, so its chart can't be invented. Small slips (a missing `sources`, a `null`, a time like "9:30 AM") are repaired rather than dropping the module, and if the model leaves fewer than four usable modules, rule-built ones fill the gap. Citations are then resolved as described under [Source links](#source-links); a fact citing an id that isn't in the chart shows **no source**.
- **Layout:** tiles first, two to a row, then cards full width. The grid packs densely, so a tile fills a gap beside another.
- **Fallback:** `modules.ts` builds a view from rules alone when the compose model is `stub` or the call fails: tiles (milestones, discharge order, target date, hospital day, oxygen, code status, family contact) and cards (since yesterday, holding up discharge, plan from the notes, vitals, imaging and tests, pertinent labs, medication changes, services, before they leave, and per-tab ones like medications due). They're ranked with the same research ratings plus what needs action in this chart, up to seven.
- **Caching:** each view is kept per patient, tab, removed and kept modules, and reused while the chart and stage are unchanged. Every response carries a `chartVersion`. **Refresh** sends `?refresh=true`, which skips the caches.

## Module controls

Each card has a header with its title; hovering the title shows the module's `about`. Controls show on hover:

- **Pin:** keeps the module on top of this tab (activity and sub-tab).
- **Lock:** keeps the module on top of every tab.
- **Collapse:** click the title.
- **Remove (×):** takes it off this tab, with an **Undo** bar for six seconds. The model is told not to generate it there again. Removing a locked module unlocks it.
- **Ask for a module:** the box under the cards takes a request in the nurse's words ("who is driving her home?"). The model generates one module for it (`POST .../modules`), which is pinned to the tab. Asking needs a model; the stub can't write free-form modules.

Pinned and locked modules **keep their intent, not their content**: the layout stores each one's id, title and `about`, every view request sends them as `kept`, and the model regenerates them from the current chart with the same id and title. If the model leaves one out, the server generates it on its own. Order on screen: locked, then pinned, then the model's own picks. The arrangement is saved per patient in the browser's `localStorage` (`useModuleLayout.ts`, key `aida-sidebar-layout-v2:`). It's a per-browser convenience, and it starts empty where storage is blocked.

**Freeze** (the snowflake button) stops the sidebar following the EHR. Tab changes and chart changes are ignored until the nurse clicks **Update now**, which loads the current tab and stays frozen, or **Unfreeze**. A source link sets a lighter pause, described under [Source links](#source-links).

## Source links

Every fact in the sidebar points to the chart record it came from, and clicking it opens that record's tab in the EHR.

1. **Ids in the snapshot:** every record in the snapshot keeps its chart id (`obs-1-041`, `ord-2-043`, `task-2-005`, `note-2-015`; the patient's own id stands for allergies, code status and isolation).
2. **Citations in the catalog:** every item, and every `note` card, has a required `sources` list (`sidebar/catalog/sources.ts`). The compose prompt asks for the ids of the records that directly state each fact.
3. **Checked on the server:** `sidebar/server/src/sources.ts` maps every chart record to its EHR location (vitals → Flowsheets › Vitals, labs → Results › Labs, inpatient meds and their doses → MAR by kind, home meds → Chart Review › Meds, orders → Orders › Active, or Signed & Held, tasks → Navigators › Discharge, notes → Notes, problems and the patient → Navigators › Admission, encounters → Chart Review › Encounters, I&O, assessments and lines → their Flowsheets tabs, reports → Chart Review by kind, worklist items → where the work is done, care team → Teams › Treatment Team). Cited ids that match no record are removed, and the view carries a `sources` map of the ones that resolved.
4. **Flagged, not hidden:** an item left with no valid source shows a red **no source** marker. The terminal and Debug panel list the bad ids. The offline fallback always cites exact ids; flags come from model-written modules.
5. **Opening a source:** each item shows one link per EHR place its records live in; hovering lists the records. Clicking posts `aida:open-source` (in `@app/contracts`) to the EHR, which switches the center pane to that activity and sub-tab (`openSource` in `EhrPage.tsx`). When the place holds exactly one record that can be selected (today: a note), the message carries its `recordId` and the EHR opens with it selected.
6. **Frozen while checking:** after a source link moves the EHR, the sidebar keeps showing the view it had instead of generating one for the source tab, with a "Paused on …" banner. It resumes when the nurse moves to any other tab or clicks **Update for this tab**.

Possible next feature: **select the cited record in every EHR tab.** `aida:open-source` carries a `recordId`, and Notes selects it (`RecordBrowser`'s `initialSelectedId`). Each other activity view needs the same change.

## Models

Use two models: a small one for workflow state and a fast, capable one for generating the UI. Both plug in through one provider-agnostic interface, so hosted or offline models can be swapped without touching the pipeline.

| Step | Job | Runs | Model fit |
| --- | --- | --- | --- |
| Discharge stage | Classify into a fixed set of stages from indicators | Only when the chart changes | Small model, hosted or offline (e.g. a 3B model through Ollama) |
| Compose view | Generate every module for the tab from the chart and the tab brief | Every tab switch not cached | `claude-sonnet-5-5` at low effort (first tile in about 2 s, view in 7–9 s, streamed). `claude-haiku-5-5` measured slower (it thinks more). Locally `qwen2.5:7b-32k` runs (about 30 s) but often cites ids that don't exist |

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
| Change what the sidebar builds on each tab | `tabTasks` in `sidebar/server/src/research.ts` |
| Change how the model is told to build modules | `sidebar/server/src/composeView.ts` (`system`, `componentGuide`, `rules`, `example`; the plan and module prompts in `composeView` and `specAsk`) |
| Change the offline fallback | `sidebar/server/src/modules.ts` |
| Add a component type | `sidebar/catalog/components/` (schema, with `module`, `about` and `sources` on each fact), `sidebar/catalog/index.ts` (list it), `componentGuide` in `composeView.ts` (when to use it) and `sidebar/web/src/GeneratedView.tsx` (renderer, calling `cite`) |
| Change the module card or its controls | `sidebar/web/src/ModuleCard.tsx` and `useModuleLayout.ts` (pin, lock, remove, ask) |
| Change where a source link goes | `sidebar/server/src/sources.ts` (and give the record an `id` in `snapshot.ts`) |
| Change how the EHR opens a source | `contracts/index.ts` (`openSourceMessageSchema`) and `openSource` in `ehr/web/src/EhrPage.tsx` |
| Change what chart data the model sees | `sidebar/server/src/snapshot.ts` |
| Change the tab context the EHR sends | `contracts/index.ts` and `ehr/web/src/SidebarFrame.tsx` |
| Change the API route | `sidebar/server/src/routes.ts` |

## Next steps

- [ ] Define the real discharge stages and indicators
- [x] Module library with page-first composition, and pin, lock, remove, add and freeze
- [x] Generate modules from the chart, briefed with the co-design research
- [ ] Review generated views with nurses
- [x] Split model config into stage and compose models
- [x] Add the first hosted model provider (Anthropic via the AI SDK)
- [x] Add an offline provider (Ollama)
- [x] Cache composed views by tab, with a refresh button
- [x] Stream components so cards appear one at a time
- [x] Link every fact to its chart source and open it in the EHR
- [x] Select the cited note in Notes
- [ ] Select the cited record in the other EHR tabs

## Try it

```cmd
npm run dev
curl -X POST http://localhost:5174/api/sidebar/patients/anne-1/view -H "content-type: application/json" -d "{\"context\":{\"activity\":\"MAR\",\"subtab\":\"Scheduled\"}}"
```

`/view` takes `{"context":{...},"hidden":[],"kept":[{"id":"discharge-barriers","title":"Holding up discharge","about":"..."}]}`. Asking for a module: `POST /api/sidebar/patients/carl-4/modules` with `{"context":{...},"request":"who is driving him home?"}`.

In the browser, open a patient, put the Sidebar in the compare pane, and switch center tabs. Each switch sends a new `/view` request and updates the sidebar.
