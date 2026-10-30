# AI Sidebar Plan

How the AI sidebar (`sidebar/`) decides what to show a nurse: it works out where the patient is in the discharge process, then generates UI components filled with chart facts that fit the activity tab the nurse has open. The pipeline, a stand-in model and the EHR hookup are built. The real indicators, component catalog and AI models come next. Update this doc when the pipeline changes.

## Framing

The capstone asks "what if we were Epic", so the sidebar is a native EHR feature with full tab awareness. It still lives in its own app so the EHR and sidebar can be built in parallel, meeting only at `@app/contracts`:

- the EHR's HTTP endpoints, which the sidebar server reads through `sidebar/server/src/ehrClient.ts`
- the tab-context message the EHR posts into the sidebar frame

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

- **Stages (placeholder):** `admitted`, `treating`, `planning`, `ready`, `discharged`.
- **Indicators:** rule-based checks on the snapshot, listed in `dischargeIndicators`. Three examples today: discharge order entered, expected discharge within 24 hours, discharge checklist complete. The real list is still to be defined.
- **Model role:** the indicator results and snapshot go into the prompt. The model weighs them and handles fuzzy signals, such as what the notes say.
- **Caching:** the stage depends only on the chart, so it's reused until chart data changes. Switching tabs doesn't recompute it.
- **Demo clock:** "now" is the latest charted time (Oct 21 in the seed data), so results read the same on any day.

With the stand-in model, both seed patients come back as `planning`: discharge is ordered and expected, but checklist items remain.

## Step 2: generative UI (compose view)

Picks components from a fixed catalog and fills them with chart facts relevant to the nurse's tab and the patient's stage. Runs on every tab switch.

- **Catalog:** `uiComponentSchema` in `contracts/sidebar.ts`. The model picks components by `type` and fills their fields. Output that doesn't match the schema is rejected.
- **Placeholder components:** `note` (title, body, `info` or `warning` tone) and `fields` (title plus label/value rows). The real catalog is still to be designed.
- **Rendering:** `GeneratedView.tsx` maps each component type to a renderer built from `@app/ui`. A component with no renderer fails `npm run typecheck`.
- **Grounding:** the prompt tells the model to use only facts in the snapshot.

This is the same idea as tool-calling genUI frameworks: the model chooses from known components and the browser draws them. Later improvements:

1. Stream components so cards appear one at a time.
2. Cache results by stage and tab, since returning to a tab often needs no new answer.

## Models

Use two models: a small one for workflow state and a fast, capable one for generating the UI. Both plug in through one provider-agnostic interface, so hosted or offline models can be swapped without touching the pipeline.

| Step | Job | Runs | Model fit |
| --- | --- | --- | --- |
| Discharge stage | Classify into a fixed set of stages from indicators | Only when the chart changes | Small model, hosted or offline (e.g. a 3B model through Ollama) |
| Compose view | Pick and fill components with valid structured output | Every tab switch | Fast model with reliable structured output |

- **Interface:** `ModelClient` in `sidebar/server/src/model.ts` has one method, `generateObject({ task, system, prompt, schema, fallback })`.
- **Today:** the only model is `stub`, which returns each step's rule-based fallback, so the sidebar runs fully offline.
- **Adding a model:** write an adapter that implements `generateObject` and register it in `models`. Every result is still validated against the step's schema.
- **Planned config change:** split `SIDEBAR_SERVER_MODEL` into `SIDEBAR_SERVER_STAGE_MODEL` and `SIDEBAR_SERVER_COMPOSE_MODEL`, each defaulting to `stub`.

## Where to make changes

| I want to… | Edit |
| --- | --- |
| Plug in an AI model | `sidebar/server/src/model.ts` (add an adapter, pick it in `.env`) |
| Change discharge indicators | `sidebar/server/src/dischargeStage.ts` |
| Change the stage list | `contracts/sidebar.ts` |
| Add a component the AI can pick | `contracts/sidebar.ts` (schema) and `sidebar/web/src/GeneratedView.tsx` (renderer) |
| Change what chart data the model sees | `sidebar/server/src/snapshot.ts` |
| Change the compose prompt or fallback | `sidebar/server/src/composeView.ts` |
| Change the tab context the EHR sends | `contracts/index.ts` and `ehr/web/src/SidebarFrame.tsx` |
| Change the API route | `sidebar/server/src/routes.ts` |

## Next steps

- [ ] Define the real discharge stages and indicators
- [ ] Design the component catalog and its renderers
- [ ] Split model config into stage and compose models
- [ ] Add the first real model adapters (hosted and offline)
- [ ] Stream components and cache composed views by stage and tab

## Try it

```cmd
npm run dev
curl -X POST http://localhost:5174/api/sidebar/patients/pt-001/view -H "content-type: application/json" -d "{\"activity\":\"MAR\",\"subtab\":\"Scheduled\"}"
```

In the browser, open a patient, put the Sidebar in the compare pane, and switch center tabs. Each switch sends a new `/view` request and updates the sidebar.
