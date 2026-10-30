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
                               GeneratedView renders components
```

1. `SidebarFrame.tsx` posts `{ type: 'aida:nurse-context', context: { activity, subtab } }` when the frame loads and whenever the center tab or sub-tab changes.
2. The sidebar web checks the message comes from the EHR page (`SIDEBAR_WEB_EHR_URL`), then calls `POST /api/sidebar/patients/:id/view` with the context.
3. The sidebar server pulls the chart, shrinks it to a snapshot, gets the discharge stage, and composes components for the current tab.
4. The sidebar web draws each component through its renderer.

## Step 1: workflow state (discharge stage)

Estimates where the patient is in discharge from the chart alone. Returns a stage, a confidence from 0 to 1, a one-line rationale, and each indicator with whether it was met and the evidence.

- **Stages (placeholder):** `admitted`, `treating`, `planning`, `ready`, `discharged`. Each has a one-line definition in `stageDefinitions` that goes to the model.
- **Indicators:** rule-based checks on the snapshot, listed in `dischargeIndicators` and ordered from early-stay to discharge signals: admitted within 24 hours, latest vitals in range, off continuous and IV medications, discharge order entered, expected discharge within 24 hours, discharge checklist complete (with the remaining items as evidence). The real list is still to be defined.
- **Rule-based estimate:** `fallbackStage` turns the indicators into a stage. A discharge order with at most two open checklist items counts as `ready`, since those are usually the bedside steps done as the patient leaves.
- **Model role:** the stage definitions, the rule-based estimate, the indicators and the snapshot go into the prompt. The model keeps the estimate unless the indicators or notes clearly say otherwise. It returns only the stage, a confidence percent and a rationale; the code attaches the indicators. Anchoring on the estimate and keeping the output small made `qwen2.5:3b` reliable.
- **Caching:** the stage depends only on the chart, so it's reused until chart data changes. Switching tabs doesn't recompute it.
- **Demo clock:** "now" is each patient's latest charted time, so results read the same on any day.

The seed patients sit at opposite ends:

| Patient | "Now" | Stage | Why |
| --- | --- | --- | --- |
| pt-001 Evelyn Carter, HF exacerbation | 10/18 ~13:00, about 3 h after admission | `admitted` | Vitals out of range, diltiazem drip running, labs and echo pending, no discharge order |
| pt-002 Marcus Nguyen, POD3 colectomy | 10/22 ~09:30, discharge day | `ready` | Discharge order and prescriptions signed and held; only the AVS review and IV removal remain |

## Step 2: generative UI (compose view)

Picks components from a fixed catalog and fills them with chart facts relevant to the nurse's tab and the patient's stage. Runs on a tab switch unless that tab's view is cached.

- **Catalog:** `sidebar/catalog/`, a package shared by the sidebar server and web, with one file per component in `components/`. Each schema's `.describe()` text reaches the model as guidance on when to use it. The model picks components by `type` and fills their fields. Output that doesn't match the schema is rejected.
- **Starter components:** `note` (callout, `info` or `warning`), `fields` (label/value rows), `checklist` (done/open items), `metrics` (up to four headline numbers) and `alerts` (concerns by severity). The real catalog is still to be designed.
- **Rendering:** `GeneratedView.tsx` maps each component type to a renderer built from `@app/ui`. A component with no renderer fails `npm run typecheck`.
- **Stage focus:** `stageFocus` tells the model what matters at each stage, for example admission safety and pending workup for `admitted`, and the remaining checklist and held discharge orders for `ready`. The offline fallback follows the same split.
- **Grounding:** the prompt tells the model to use only facts in the snapshot.
- **Sources:** see [Source links](#source-links).
- **Caching:** each composed view is kept per patient, activity and sub-tab, and reused while the chart and the stage it was built from are unchanged. Returning to a tab is instant and the sidebar's "Updated" time shows when the view was made. The sidebar's **Refresh** button sends `?refresh=true`, which skips both caches and asks both models again; other tabs then rebuild on their next visit because the stage they were built from was replaced. Caches live in server memory and reset when the sidebar server restarts.

This is the same idea as tool-calling genUI frameworks: the model chooses from known components and the browser draws them. Later improvement: stream components so cards appear one at a time.

## Source links

Every fact in the sidebar points to the chart record it came from, and clicking it opens that record's tab in the EHR.

1. **Ids in the snapshot:** every record in the snapshot keeps its chart id (`obs-1-041`, `ord-2-043`, `task-2-005`, `note-2-015`; the patient's own id stands for allergies, code status and isolation).
2. **Citations in the catalog:** every item, and every `note` card, has a required `sources` list (`sidebar/catalog/sources.ts`). The compose prompt asks for the ids of the records that directly state each fact.
3. **Checked on the server:** `sidebar/server/src/sources.ts` maps every chart record to its EHR location (vitals → Flowsheets › Vitals, labs → Results Review › Labs, inpatient meds → MAR by kind, home meds → Chart Review › Meds, orders → Orders, or Signed & Held, tasks → Navigators › Discharge Navigator, notes → Notes, problems and the patient → Navigators › Admission Navigator, encounters → Chart Review › Encounters). Cited ids that match no record are removed, and the view carries a `sources` map of the ones that resolved.
4. **Flagged, not hidden:** an item left with no valid source shows a red **no source** marker. The terminal and Debug panel list the bad ids. Small local models often cite names or note titles instead of ids, so expect flags with `qwen2.5:7b`.
5. **Opening a source:** each item shows one link per EHR place its records live in; hovering lists the records. Clicking posts `aida:open-source` (in `@app/contracts`) to the EHR, which switches the center pane to that activity and sub-tab (`openSource` in `EhrPage.tsx`).
6. **Frozen while checking:** after a source link moves the EHR, the sidebar keeps showing the view it had instead of generating one for the source tab, with a "Paused on …" banner. It resumes when the nurse moves to any other tab or clicks **Update for this tab**.

Possible next feature: **scroll to and highlight the cited record** in the EHR tab. The message already has room for it: add the record id to `aida:open-source`, and have each EHR activity view scroll to and highlight the row with that id. It needs a change in every activity view, which is why it isn't in yet.

## Models

Use two models: a small one for workflow state and a fast, capable one for generating the UI. Both plug in through one provider-agnostic interface, so hosted or offline models can be swapped without touching the pipeline.

| Step | Job | Runs | Model fit |
| --- | --- | --- | --- |
| Discharge stage | Classify into a fixed set of stages from indicators | Only when the chart changes | Small model, hosted or offline (e.g. a 3B model through Ollama) |
| Compose view | Pick and fill components with valid structured output | Every tab switch | Fast model with reliable structured output |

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
| Add a component the AI can pick | `sidebar/catalog/components/` (schema, with `sources` on each fact), `sidebar/catalog/index.ts` (list it) and `sidebar/web/src/GeneratedView.tsx` (renderer, calling `cite`) |
| Change where a source link goes | `sidebar/server/src/sources.ts` (and give the record an `id` in `snapshot.ts`) |
| Change how the EHR opens a source | `contracts/index.ts` (`openSourceMessageSchema`) and `openSource` in `ehr/web/src/EhrPage.tsx` |
| Change what chart data the model sees | `sidebar/server/src/snapshot.ts` |
| Change the compose prompt or fallback | `sidebar/server/src/composeView.ts` |
| Change the tab context the EHR sends | `contracts/index.ts` and `ehr/web/src/SidebarFrame.tsx` |
| Change the API route | `sidebar/server/src/routes.ts` |

## Next steps

- [ ] Define the real discharge stages and indicators
- [ ] Design the real component catalog and its renderers (starters are in `sidebar/catalog/`)
- [x] Split model config into stage and compose models
- [x] Add the first hosted model provider (Anthropic via the AI SDK)
- [x] Add an offline provider (Ollama)
- [x] Cache composed views by tab, with a refresh button
- [ ] Stream components so cards appear one at a time
- [x] Link every fact to its chart source and open it in the EHR
- [ ] Scroll to and highlight the cited record in the EHR tab

## Try it

```cmd
npm run dev
curl -X POST http://localhost:5174/api/sidebar/patients/pt-001/view -H "content-type: application/json" -d "{\"activity\":\"MAR\",\"subtab\":\"Scheduled\"}"
```

In the browser, open a patient, put the Sidebar in the compare pane, and switch center tabs. Each switch sends a new `/view` request and updates the sidebar.
