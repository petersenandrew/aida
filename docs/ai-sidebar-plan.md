# AI Sidebar Plan

How the AI sidebar works: the design team's **aida component** draws it inside the EHR, and the **sidebar server** decides what goes in it. The server reads the chart, works out the care stage, and has a model write the cards from the chart, following the design team's Rules ([sidebar-rules.md](sidebar-rules.md)). Update this doc when the pipeline changes. The Rules say what the sidebar must do; this doc says how this repo does it.

## Framing

The capstone asks "what if we were Epic", so the sidebar is a native EHR feature with full tab awareness. The parts still stay separate, meeting only at `@app/contracts`:

- **The component** (`sidebar/component/`): the design team's runtime, vanilla JS in a Shadow DOM. It owns the cards, Freeze, Stack, Pin/Lock, Add Card, the stage notice and all motion. It is served by the sidebar server and imported by the EHR at runtime, never bundled into it.
- **The EHR host** (`ehr/web/src/aida.tsx`): mounts the component into EHR slots and connects it to the sidebar API, the EHR's checklist and source navigation.
- **The sidebar server** (`sidebar/server/`): reads the chart through the EHR API (`ehrClient.ts`), runs the models, and answers in the component's data contract (`contracts/sidebar.ts`, mirroring `sidebar/component/data-contract.js`).

`ehr/*` and `sidebar/*` never import from each other.

## Flow

```
EHR web :5173                                Sidebar server :3002                     EHR server :3001
─────────────                                ────────────────────                     ────────────────
import(":3002/aida-component/aida.js")  ──▶  static sidebar/component
mountAida(tag, launcher, panel slots)
nurse opens aida / switches tab
  composeSidebar(request)
    POST /api/sidebar/patients/:id/compose ─▶ ehrClient ──────── GET /api/ehr/… ──▶ chart
                                              toSnapshot
                                              assessDischargeStage (cached per chart)
                                              composeView (model or rules)
                                              resolveSources → buildCards
    ◀── progress lines, then the payload ─────┘
  component validates and renders
Add Card → requestCards → POST /cards
checklist tick → PATCH /api/ehr/…/tasks/:id → GET /stage → proposeStage
source link → onSourceNavigate → openSource (EHR tab)
```

1. The EHR imports the component from `EHR_WEB_SIDEBAR_URL` and mounts it closed. Its tag sits in the compare pane's tab row, its launcher in the toolbar, its panel in the compare pane (33–50% of the content width).
2. When the nurse opens aida, the host calls `load()` with the patient, the open tab and its information context (`workflowOf`: Discharge Navigation on Navigators › Discharge, Patient Overview elsewhere). A tab the nurse stays on for 300 ms calls `setContext(context, tab)`; Freeze holds it. While the sidebar is closed or hidden, tab changes wait, and a composition in progress is cancelled (`cancel()`); when it's shown again it asks for the current tab's view, which the server answers from its cache when it has one.
3. The component calls `composeSidebar`, which the host sends to `POST /compose` with the tab, the stage (null on first load), the locked cards and the removed card ids. Progress lines feed the component's retrieval feedback. On a first load the detected care stage follows as soon as it's known (a `stage` event), and the header shows it while the cards are still being written.
4. The server answers with `{ patient, stages, stage, context, cards, optionalTopics, detectedStage }`. When `detectedStage` differs from the stage shown, the host calls `proposeStage()` once; the nurse decides through the "New care stage detected" notice.

## Step 1: care stage

`dischargeStage.ts` classifies the chart into the Rules' stages: **admitted**, **treating**, **planning**, **ready** (one per stage dot). It returns the stage, a confidence, a rationale and the indicators it checked.

- **Indicators:** rule-based checks on the snapshot, from early-stay to discharge signals: admission documentation still open, within 24 hours of admission, latest vitals in range, off IV medications, target discharge date set, discharge checklist started, discharge order signed, discharge checklist complete.
- **Rule-based estimate:** the latest signal wins. A signed discharge order means `ready`; a target date or a discharge checklist means `planning`; open admission documentation or the first 24 hours means `admitted`; anything else is `treating`.
- **Model role:** keeps the estimate unless direct chart evidence supports another stage, and never infers readiness from a date or checklist count alone.
- **Confirmation:** the first load uses the detected stage. After that, compositions use the stage the nurse confirmed; a new detection is only proposed. `GET /stage` is asked again after a checklist write.
- **Demo clock:** "now" is each patient's latest charted time, so results read the same on any day. Checklist ticks are stamped on that clock too.

The demo has two patients, `anne` and `carl`, whose stays run through four stages; the Stage menu moves a patient between them (`ehr/server/data/seed/patients/`):

| Patient | "Now" | Stage | Deciding signals |
| --- | --- | --- | --- |
| anne at stage 1 Anne Brooks, hip hemiarthroplasty | 10/27 18:30, 3 h after arriving from PACU | `admitted` | Admission database open, admitted 22 h ago, cefazolin and correction insulin due, pathology pending |
| anne at stage 2 | 10/29 14:00, POD 2 | `treating` | Delirium overnight (resolved), Hgb 9.4, PT 40 ft, meds resumed; no target date or checklist |
| anne at stage 3 | 10/30 15:00, POD 3 | `planning` | Target discharge 10/31, 16-item checklist created, DME and home health pending |
| anne at stage 4 | 10/31 10:30, discharge morning | `ready` | Discharge order signed 10:20; commode delivery, home health start, enoxaparin return demo, AVS still open |
| carl at stage 1 Carl Davis, MRSA foot osteomyelitis | 10/28 21:30, 3 h on the unit | `admitted` | Admission database open, sepsis on arrival, cultures pending, MRI preliminary, NPO for OR |
| carl at stage 2 | 10/31 14:00, POD 2 | `treating` | Bacteremia, vancomycin re-dosed, wound packing, margin pathology pending; no target date |
| carl at stage 3 | 11/3 14:00, POD 5 | `planning` | Target discharge 11/5, 20-item checklist, home infusion authorization pending |
| carl at stage 4 | 11/5 10:00, discharge morning | `ready` | Discharge order signed 09:40; wife's teach-backs, wound supplies, ID lab order, MRSA handoff still open |

## Step 2: composing the cards

- **Templates:** `sidebar/catalog/` holds the six approved templates as the model writes them: `info` (label, value, optional status), `list` (title, one detail line, date), `metric` (label, value, unit), `checklist` (EHR discharge tasks only), `tracker` (ordered steps, each completed, in progress or pending) and `calendar` (dated events). Every card has a `category` (one of the six), a `title`, a `module` id and an `about` (the question it answers, so a locked card can be rewritten from newer data). Every fact cites the record ids it came from.
- **One call:** `composeView.ts` sends the system prompt (how to build cards, the Rules' grounding, template and category rules, the fixed EHR panel's facts, the template shapes, an example), then the chart (`chartForPrompt`, marked for the prompt cache), then the brief (`researchBrief`: the information context and its Value 2+ information needs, the open tab, the stage and its priority), then the nurse's locked and removed cards. The model aims for seven cards.
- **Stage alongside:** on first load, composing starts at once with the rules' stage while the model judges it; if they disagree, that compose is stopped and redone (`composeWhileDetecting` in `routes.ts`).
- **Plain JSON, checked per card:** each card is checked against the catalog on its own, so a malformed one is dropped and logged instead of failing the view. Locked cards the model skipped are written one by one; too few usable cards are topped up with rule-built ones.
- **Grounding:** `resolveSources` drops any fact whose citations don't match a chart record, and any card left empty. The component rejects a payload with one unresolved citation, and the Rules say no source, no fact.
- **Payload:** `payload.ts` turns the checked cards into the component's shape. Each fact links its first source; every cited record carries the EHR place it lives in (`sourceTitle`, e.g. "Flowsheets › Vitals") and its location for navigation. Metric tiles take their value, time and trend from the readings they cite; blood pressure pairs systolic and diastolic readings.
- **Progress:** `POST /compose` streams progress lines (retrieving records, identifying the stage, one line per card written) before the payload. Cards appear together, as the Rules ask.
- **Caching and effort:** composed cards are reused per patient, context, tab, stage, locked and removed cards while the chart is unchanged. The system prompt and chart are prompt-cached, so a tab switch mostly pays for the brief. The compose call runs at `low` effort.
- **Fallback:** `modules.ts` builds cards from rules alone when the compose model is `stub`, the call fails, or in demo mode. They are ranked by the co-design Value for the context, the stage emphasis and what needs action, never by tab. Cards only on topics below Value 2 wait for Add Card, except clinical safety items needing action.

## Add Card

The Add Card list shows the context's optional topics (Value below 2) and the cards the nurse removed. A topic is available when a rule-built card on it has data; otherwise it shows Not found. Picking topics calls `requestCards`, which the host sends to `POST /cards`: one `composeModule` call per topic, told which cards are already shown so it doesn't repeat them. The overlay closes at once (a click outside it also closes it, like Back) and a strip above the cards shows what is being added, with Cancel, which drops the request and its model calls. The component merges the returned cards into the current composition (an existing card with the same id is updated) without regenerating the rest or leaving Freeze.

## Card controls

These are the component's own (see the Rules): Pin moves a card to the top on this tab; Lock keeps it on every tab and sends it as a locked card, which the model rewrites from current data; Remove hides it until restored from Add Card; Stack, drag ordering, Freeze and the stage notice behave as the Rules describe. Switching patients starts a new session.

## Source links and checklist

- **Source links:** every chart record has an EHR place (`chartSources` in `sources.ts`): vitals → Flowsheets › Vitals, labs → Results › Labs, meds and doses → MAR, home meds → Chart Review › Meds, orders → Orders, tasks → Navigators › Discharge, notes → Notes (selected), and so on. Clicking a source opens that place in the center pane; the tab it opens doesn't regenerate the sidebar.
- **Checklist:** ticking a task calls the EHR's task PATCH; the component shows the change only after the EHR answers, with the time it recorded.

## Models

| Step | Job | Runs | Model fit |
| --- | --- | --- | --- |
| Discharge stage | Classify into a fixed set of stages from indicators | Only when the chart changes | Small model, hosted or offline (e.g. a 3B model through Ollama) |
| Compose | Write every card for the tab from the chart and the brief | Every tab switch not cached | `claude-sonnet-5-5` at low effort. Locally `qwen2.5:7b-32k` runs but often cites ids that don't exist; those facts are dropped |

- **Interface:** `ModelClient` in `sidebar/server/src/model.ts` has one method, `generateObject({ task, system, prompt, schema, fallback })`.
- **Config:** `SIDEBAR_SERVER_STAGE_MODEL` and `SIDEBAR_SERVER_COMPOSE_MODEL`, each `stub` or `<provider>:<model id>`.
- **Providers:** `anthropic` and `ollama` are registered in `model.ts`; add others from `@ai-sdk/*`.
- **Demo mode:** `/api/sidebar/demo/*` always uses the rule-built cards, paced like a model.

## Where to make changes

| I want to… | Edit |
| --- | --- |
| Change the sidebar's look or interactions | `sidebar/component/` (the design team's runtime; mark changes `aida:`) |
| Change where aida sits in the EHR, or what the EHR passes it | `ehr/web/src/aida.tsx` and `EhrPage.tsx` |
| Change the information needs or stage priorities | `sidebar/server/src/research.ts` |
| Change how the model is told to build cards | `sidebar/server/src/composeView.ts` (`viewSystem`, `componentGuide`, `rules`, `example`) |
| Change a template's fields | `sidebar/catalog/components/`, `payload.ts` (payload mapping) and the component's renderer |
| Change the offline fallback | `sidebar/server/src/modules.ts` |
| Change discharge indicators | `sidebar/server/src/dischargeStage.ts` (stage names in `contracts/sidebar.ts`) |
| Change where a source link goes | `sidebar/server/src/sources.ts` (and give the record an `id` in `snapshot.ts`) |
| Change what chart data the model sees | `sidebar/server/src/snapshot.ts` |
| Change the API | `sidebar/server/src/routes.ts` and `contracts/sidebar.ts` |

## Next steps

- [ ] Hide Add Card topics already covered by a shown card instead of marking them Not found
- [ ] Reflect checklist ticks made in the EHR in an open sidebar without regenerating
- [ ] Classify `discharged` and `unknown` stages
- [ ] Select the cited record in EHR tabs other than Notes
- [ ] Review generated views with nurses

## Try it

```cmd
npm run dev
curl -N -X POST http://localhost:3002/api/sidebar/patients/anne/compose -H "content-type: application/json" -d "{\"context\":\"discharge\",\"tab\":{\"activity\":\"Navigators\",\"subtab\":\"Discharge\"}}"
```

Add Card: `POST /api/sidebar/patients/anne/cards` with `{"context":"discharge","tab":{...},"stage":3,"topics":["Current medications"]}`. Stage: `GET /api/sidebar/patients/anne/stage`.

In the browser, open a patient, click the aida logo in the toolbar, and switch tabs.
