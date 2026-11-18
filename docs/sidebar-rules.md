# aida Sidebar Rules

*Product and implementation specification | November 16 2026*

> **Source:** the design team's Rules, delivered with the aida component on November 16 2026 (`Rules for aida Sidebar.docx`). The rules below are theirs, unchanged. This box records how this repository implements them and where it differs. Update the box, not the rules, when the build changes.
>
> **Where each part lives**
>
> | Part of the Rules | In this repo |
> |---|---|
> | Runtime component (templates, Freeze, stacking, Add Card, motion) | `sidebar/component/`, as delivered, with small patches marked `aida:` |
> | EHR host (aida tab, launcher, panel, tab context, source navigation, checklist writes) | `ehr/web/src/aida.tsx`, used by `EhrPage.tsx` |
> | AI selection and data access (`composeSidebar`) | `sidebar/server/`: `POST /api/sidebar/patients/:id/compose` |
> | Co-design Values, initial and optional topics, composer priorities | `sidebar/server/src/research.ts` |
> | Prompt rules (grounding, templates, categories, fixed panel, no recommendations) | `sidebar/server/src/composeView.ts` |
> | Approved templates as the model writes them | `sidebar/catalog/components/` |
> | Care stage classifier | `sidebar/server/src/dischargeStage.ts` |
>
> **How it differs from the Rules**
>
> - **AI disclosure.** Selection is done by a model when `SIDEBAR_SERVER_COMPOSE_MODEL` names one. With `stub`, and always in demo mode, no model runs: the cards are rule-built (`sidebar/server/src/modules.ts`), except for the views in `sidebar/server/recordings/compose-views.json`, which replay cards a model wrote earlier.
> - **Context and tabs.** Navigators › Discharge uses Discharge Navigation; every other tab uses Patient Overview. Every EHR tab change regenerates the sidebar for that tab (Freeze holds it), and the open tab promotes what is relevant to it. No tab is mapped to fixed cards. Following a source link opens a tab without regenerating.
> - **Care stages.** Four stages are produced: admitted, treating, planning and ready, one per stage dot. `discharged` and `unknown` are not produced yet: the demo has no discharged patient, and the classifier keeps the rule-based estimate unless the chart says otherwise.
> - **Stage transitions.** The first load uses the detected stage. Later compositions use the stage the nurse confirmed, and a newly detected stage is only proposed through the notice: after a composition, after a checklist write, or after the chart changes (the demo's stage menu). The EHR shows a chart change first. A composition still running when the chart changes restarts by itself with the new chart, at the stage it detects, without a notice; otherwise the stage check runs afterwards in the background, and at the stage shown nothing changes on screen until the next regeneration brings the new data in. Freeze holds the proposal. Unfreeze shows the notice only for a newly detected stage: after a tab or chart change it regenerates for the current tab, and with nothing changed it only releases Freeze.
> - **Updates.** A field is marked updated only when the EHR record it cites changed (each record carries a version that changes with its content) or was charted after the previous composition. A card regenerated with different wording, or showing chart information that was already there, is not an update, and neither is the nurse's own checklist tick, in the sidebar or in the EHR. Unlike the Rules, an update is also read without a click: its marking fades once the card has been on screen for about 2.5 seconds, or when the nurse scrolls past it. Following an Updates Summary link reads that update and removes it from the summary, which goes once none is left. Selecting the aida tab clears its yellow, and it doesn't turn yellow while aida is the tab shown. Unlike the Rules, a checklist tick shows at once and is undone if the EHR refuses it.
> - **Add Card.** Optional topics (Value below 2) are written on demand when the nurse picks them, not composed in advance. A topic shows Not found when no rule-built card on it has data. A topic already covered by a shown card currently comes back as Not found instead of being hidden. Clicking Add closes the overlay at once; the cards are written in the background with a Cancel in a strip above the cards, and a click outside the panel closes it like Back.
> - **Checklist.** Only the EHR's discharge checklist tasks use the Checklist template, because ticking one writes to the EHR (`PATCH /api/ehr/patients/:id/tasks/:taskId`). The server drops checklist items that don't cite an EHR task and takes each item's done state from the chart. Other actionable items use Info Row with a status. In the Discharge Navigation context the server always adds the discharge checklist itself, copied from the EHR, instead of leaving it to the model.
> - **Sources.** A source link opens the EHR place where the records live. Only notes are also selected inside that place.
> - **Fixed EHR panel.** The facts the EHR already shows (storyboard and Sidebar Summary) are listed in the prompt so the AI doesn't repeat them in standalone cards.
> - **Tag.** The aida tag is one of the EHR's own activity tabs, not the component's tag: it reorders and drags between the center and right panes like any other tab, keeps the aida mark, its close control and the yellow update state, and the panel shows in whichever pane holds it.
> - **Width.** aida opens in the compare pane at 33% of the EHR content width and resizes between 33% and 50% there; in the center pane it takes the pane's width.
> - **Not implemented.** Detaching into a separate window, safety alert presentation, skeleton placeholders, and Value-based ranking beyond what the prompt and the rule-built fallback do.

This specification defines how aida selects source-backed information, uses the approved Hi-fi components, and responds to user actions in an EHR. The EHR database is the source of patient facts. Co-design research defines information needs. The delivered runtime contains presentation and interaction logic, with no patient fixtures or fixed topic-to-card selection engine. All delivered interfaces, code comments, documentation and UI copy are in English.

## Patient scope and initial composition

All sidebar behavior is scoped to the active patient. Switching patients starts a separate generation and must not carry the previous patient’s cards, Pin, Lock or frozen display into the new patient context.

The prototype initially targets seven content cards, selected only from the approved library. Static patient context and the bottom attribution/control area do not count as content cards. Do not invent data or empty cards to reach seven.

When an entire card has no usable content, omit the card. Seven is the initial automatic-generation target. User-requested additions can increase the displayed total beyond seven; do not remove existing cards merely to enforce the initial target.

## Responsive size and detaching

Initial sidebar width is 33% of the usable content area of the EHR application window, not 33% of the physical monitor. The current approximately 475 px design is a reference implementation at its reference desktop size, not a universal fixed width.

The initial width is also the minimum resize width for that EHR window. Users can enlarge the sidebar up to 50% of the EHR application window’s usable content width. Use the same window-content basis for the 33% initial width and 50% maximum.

Cards, charts and layout adapt to available width through fluid sizing and reflow. Maintain readable text and usable controls rather than scaling everything as a single image.

When detached into a separate window, retain the sidebar’s actual width and height at detachment. Preserve the active patient, cards, order and control states. When dragged back into the EHR, restore the docked sidebar layout and initial 33% width; preserve current content and control states rather than resetting the patient session.

## Static controls and stacked cards

The fixed bottom bar contains Stack or Unstack, Freeze or Unfreeze, and Add Card. The aida tag and EHR launcher logo belong to the EHR, outside the sidebar body.

Keep bottom-bar buttons 8 px apart in both active and inactive states. Stack and Freeze use the approved purple background and white icon when active. Hover reveals the action label toward the left and pushes preceding controls aside in layout without covering them. Labels are Stack or Unstack, Freeze or Unfreeze, and Add Card.

Use an orderly, slightly tilted Wallet-style stack. Collapsed cards show their title and category with the approved corner glow on white; card content and source footer appear only when opened. Opening makes the card flat. Multiple cards can stay open independently. All collapsed cards have the same height, including the final card. Screen View top and bottom padding are equal.

## Card Controls and Ordering

### Pin

Pin moves a card to the top within the current tab’s sidebar state. Pin does not require the card to persist when the user moves to another EHR tab and new information is generated. Returning to a previous tab and restoring its earlier Pin state is not yet specified.

### Lock

Lock moves a card to the top and requires it to remain included when the AI generates the sidebar for another EHR tab for the same patient. The maximum number of locked cards is the card-count limit of the current tab’s generation. With a seven-card initial generation limit, up to seven cards can be locked in that tab state. Stacking supports displaying retained cards compactly.

Lock preserves inclusion and top placement, not stale content. Locked cards continue to receive source-backed data updates, and changed content must be visibly marked using the approved Update mode. Lock cards appear before Pin cards.

### Freeze

Freeze pauses automatic regeneration when the active EHR tab or proposed care stage changes. It does not disable manual actions. Users may add or restore cards, remove cards, reorder ordinary cards, toggle Pin or Lock, open charts, or interact with checklists while frozen. Manual actions retain Freeze and do not regenerate existing cards. Pin and Lock drag restrictions still apply. Changing patients clears Freeze and all previous patient content. Selecting Unfreeze opens the confirmation notice; only Regenerate releases Freeze and recomposes for the current context. Stay & Freeze keeps the existing composition frozen.

### Manual ordering

Users can drag ordinary cards to change their order. Pinned and locked cards cannot be dragged until their corresponding state is removed. A card with both states must have both removed before dragging.

Dragging works in stacked and unstacked layouts. Starting a drag temporarily collapses other cards into a stack to make room. Dropping or cancelling restores their prior expansion states. Opening another stacked card does not close an already opened card.

Preserve manual order while the user is interacting with the sidebar. Do not automatically reshuffle the visible cards during use.

Keep Lock cards before Pin cards, followed by ordinary cards. A card with both states belongs to the Lock group. Preserve the relative order of existing cards within each group; never use grouping as permission to reshuffle a user interaction. User-requested additions can exceed the seven-card initial target.

### Add information

Both Add Card entry points open the same Screen View overlay: the bottom-bar icon and the final Add Card tile. List eligible Co-design optional topics and removed cards. Hide topics already included in the displayed content. Keep Not found selections visible and unavailable for selection; do not fabricate data.

Convert selected information needs into approved templates using source-backed patient data. Do not treat the selection itself as evidence that the patient has a particular condition or result.

Check existing cards before adding content. Update or extend an existing card when it already covers the requested information; do not create duplicate facts or cards unnecessarily.

If the selected topic has no available data, do not generate an empty card. Report the unavailable selection in the add-information flow.

The Add Card overlay covers only Screen View, leaving the patient header and bottom bar visible. Keep its heading, Back and Add buttons, and source footer fixed. Only the information list scrolls. Selections persist during scrolling. Back cancels; Add applies selected available information without unfreezing or regenerating the other cards.

### Remove

Remove hides a sidebar card without deleting its underlying EHR records. Make it available in Add Card for manual restoration without duplication. In the current prototype, keep removed cards suppressed until explicitly restored during the patient session. Resetting or switching patients begins a new session.

## Generation and Stage Changes

### Patient and work context

Use the active patient, encounter information, available chart snapshot, current EHR tab and current care stage to determine information needs. Care stage provides baseline priorities; the open activity promotes directly relevant information. Important safety information is not excluded merely because a different tab is open.

### Care stage classifier

- **admitted**: Initial workup and stabilization; admission tasks and results may be pending.
- **treating**: Active treatment; discharge preparation is not yet the principal workflow.
- **planning**: Discharge preparation alongside ongoing care, with documented preparation items remaining.
- **ready**: Documented discharge workflow is near its final steps. This UI stage is not a clinical determination that discharge is safe.
- **discharged**: The chart records that the patient has left and the encounter is finished.
- **unknown**: The available evidence is insufficient or conflicting. Do not force a known stage.

A rule-based estimate may be supplied to the classifier. Keep it unless direct chart evidence supports another stage. Return structured output with the proposed stage and its supporting record IDs. Do not infer readiness solely from a date or checklist count.

### User approval before a stage transition

When an established care stage may change, retain the current stage and cards and show an inline notice directly below the patient header. Use the heading New care stage detected. Use the text The current workflow suggests {proposed stage}. Regenerate your sidebar for this stage? Render the proposed stage name in bold from the actual classification result, never as a fixed example label. Keep supporting record IDs in the classification result.

Regenerate only after approval. The initial proposal offers Keep & Freeze and Regenerate. Keep & Freeze retains the existing displayed stage and composition and activates Freeze. The Unfreeze confirmation uses the same heading and dynamic stage sentence, with Stay & Freeze and Regenerate. Avoid repeated prompts for unchanged evidence.

During Freeze, retain incoming tab and proposed-stage context without automatically regenerating. Unfreeze asks whether to regenerate for that current context. Initial classification and later stage-transition approval are separate operations.

### Composer priorities

admitted prioritizes admission safety and workup; treating prioritizes treatment response, trends and open orders; planning prioritizes discharge preparation; ready prioritizes documented remaining discharge steps; discharged prioritizes a short source-backed stay summary.

Safety candidates include newly recorded critical/out-of-range values, a documented medication-allergy conflict, and changed code/isolation status. Use provided flags or validated rules; do not invent clinical thresholds. Notify without displacing an interaction in progress; the exact alert presentation remains to be designed.

### Processing feedback

Distinguish retrieving source data from organizing/preparing content for display. Retrieval feedback reflects actual source-request status. Preparation feedback reflects actual processing. Skeleton placeholders are deferred and are not required in the current prototype. Do not show fabricated completion percentages.

### Regeneration motion

Initial retrieval uses the full retrieval view. Subsequent regeneration uses an inline progress region below the patient header. After a choice, collapse the notice upward from bottom to top. For regeneration, expand the progress region downward so it pushes the cards rather than overlays them. Collapse cards into the stack before reordering or inserting content. Display completion, retract progress, then restore the previous viewing mode. Restore an all-unstacked view with an unstack animation; keep an all-stacked view stacked; a mixed open/closed view becomes all stacked.

The notice dot stays fixed in size. A thin radar-like purple ring expands outward and fades, five slow cycles of approximately 1.8 seconds, then stops. Do not make the center dot grow and shrink. Rerendering unrelated content must not restart the five cycles. Respect reduced-motion preferences. Processing messages summarize actual retrieval or organization steps and never expose or fabricate internal model reasoning.

## Co design Information Selection

This section defines the information needs used to search patient data and compose sidebar cards. It uses the Value column from Data Analysis - Patient Overview and Data Analysis - Discharge Navigation. The threshold and EHR deduplication rules below are the current product decisions; historical component suggestions and participant stickers are research context, not executable instructions.

### Value groups and initial coverage

Value 3, 2.5 and 2 are initial information requirements for the selected context. Search each applicable item and cover available, relevant content after fixed-field deduplication. Higher Value provides a relative priority reference, not a clinical risk score or a complete ranking formula.

Value is internal research metadata used for retrieval priority and initial versus optional selection. Never display its numerical scores or thresholds in the prototype, sidebar, Add Card list or coverage interface. It is not a patient fact or a clinical risk score. An information requirement is not a fixed card or a fixed template mapping.

Value 1.5, 1 and 0.5 belong to the optional Add information list in the static area. Do not automatically generate a standalone card for these topics. Users can select topics to request additional source-backed information. Necessary supporting context and new safety-relevant changes may still appear under the rules below.

An information item is not a card. Combine related items into approved templates and target seven initial content cards. Do not invent content to reach seven or silently discard initial requirements to force the count. Record any coverage conflict for review.

Patient identification information (name, DOB, age) is excluded from both generated-content lists. The sidebar static header retains only patient name and MRN for identity confirmation and does not count toward seven content cards.

### Patient Overview initial information

- Value 3: Medical History; Progress notes of MDs and discharge mile markers; Code status; Doctor or team following patient; Admission date.
- Value 2.5: Reason for Admission; Vital Signs; Lab Results; Imaging & Test Results; Recent Changes in Condition; Treatments & Procedures; Treatment Progress; Pending Tests & Results.
- Value 2: Primary Diagnosis; Current Symptoms; Risk Factors & Safety Alerts; Isolation Status.
### Patient Overview optional information

- Value 1.5: Allergies; Current Medications; Home Care Needs; Discharge Medications; Follow-Up Appointments; After Visit Summary; Self-Care Instructions.
- Value 1: Patient Demographics; Medication Changes; Warning Signs & When to Seek Help; Caregiver & Family Support; Active Orders.
- Value 0.5: Care Plan.

Patient Demographics remains a source topic with Value 1, but name, DOB and age are excluded. Remove fields already covered by the fixed EHR panel; show this option only if additional eligible information remains. Apply the same deduplication to all optional topics.

## Co design Discharge Navigation

### Discharge Navigation initial information

- Value 3: Treatments & Procedures; Treatment Progress; Estimated Discharge Date; Discharge order present; Discharge plan; Durable medical equipment delivered; Outpatient care established and ready for patient (home health, skilled nursing facility, assisted living facility, acute rehabilitation unit and other documented services).
- Value 2.5: Imaging & Test Results; Pending Tests & Results.
- Value 2: Vital Signs; Lines, drains, airway - Keep or remove?; Skin check; After visit summary covering medications, education, follow-up appointments, warning signs and when to seek help; Patient belongings including medications.
### Discharge Navigation optional information

- Value 1.5: Patient Demographics; Reason for Admission; Lab Results; Risk Factors & Safety Alerts; Current Medications; Medication Changes; Home Care Needs; Discharge Medications; Follow-Up Appointments; Warning Signs & When to Seek Help; After Visit Summary; Self-Care Instructions; Caregiver & Family Support.
- Value 1: Medical History; Current Symptoms; Recent Changes in Condition.
- Value 0.5: Primary Diagnosis; Allergies; Care Plan.
### Overlapping topics

The workshop includes both a broad After Visit Summary topic at Value 1.5 and a specific discharge summary bundle at Value 2. Preserve both source values, but cover the specific bundle initially when data exists. Suppress or mark already-covered optional content instead of generating a second copy. Apply this principle to equipment, services, medications, education and follow-up topics when their content overlaps.

### Source interpretation

Use the Value column for these groups, not individual participant importance labels. Ignore blank rows, missing values and spreadsheet errors such as #DIV/0!. Do not assign a Value to unspecified Custom entries.

Participant Pin, Lock, alert, down-arrow and remove stickers indicate research preferences. Do not automatically apply card controls from these stickers.

Map historical Data Grid to the current Metric Grid where appropriate; use current Tracker, Checklist and Info Row rules rather than historical Status Bar or Optional Slot suggestions. Component selection remains based on information purpose.

## Co design Retrieval and Composition Logic

### Fixed EHR information and necessary context

The supplied fixed-panel example displays patient name, sex, age, DOB, MRN, language, bed and unit, code status, guardian or health care proxy, insurance, COVID-19 vaccination status, isolation, attending physician, allergies, admission dates and length of stay, patient class, GMLOS and listed diagnoses/problems. This is the observed panel inventory, not a universal assumption about every EHR. Compare actual displayed fields when integrating.

Avoid standalone cards that only repeat unchanged information already visible in the fixed panel. Do not exclude an entire topic merely because some of its fields are displayed there.

Include repeated information when it is necessary to understand a card, directly supports a current task, risk or arrangement, or documents a new change. For example, caregiver identity may accompany pending caregiver teaching; allergy context may accompany a documented medication conflict.

For care team information, omit a duplicate attending-only card but retain additional consulting teams. For diagnoses and history, retain relevant details not already shown. Code status, isolation and admission date normally need no standalone repetition, but may appear as necessary context or changes.

### Processing sequence

1. Select the active patient, current data snapshot and information context (Patient Overview or Discharge Navigation).
2. Build the search checklist from that context’s Value >= 2 items. Add optional topics only when the user selects them, subject to necessary-context and safety-change exceptions.
3. Retrieve matching facts from the selected patient and current or previously known stages. Do not use future-stage outcomes. Preserve supplied dates, units, status and provenance; preserve stable EHR record IDs throughout preparation.
4. Compare the retrieved facts with the actual fixed EHR panel and existing cards. Remove redundant standalone presentation while retaining necessary context, changes and distinct information.
5. Group related facts into card content, prioritize by context and Value, and apply documented safety rules. An item with no usable content creates no empty card. Individual missing fields use the approved data states.
6. Assign one of the six approved categories to each card based on its complete content and purpose. Select an approved component independently, then let the renderer apply its template and paired label/glow colors.
7. Validate coverage, provenance, duplicate facts, checklist counts and the initial card target before rendering. Keep an internal coverage record for each initial topic: included, covered by the fixed panel, no usable data or unresolved grouping. Do not present these internal labels as patient facts.
8. Populate the static Add information list with eligible Value < 2 topics. Exclude patient identity fields and content already covered. On selection, search again and update an existing relevant card or generate an additional approved card without duplication.
### Runtime and EHR responsibilities

Use current EHR source records and the information-selection rules to compose approved card inputs. The reusable component renders these inputs and owns the accepted UI interactions. The EHR supplies database access, actual AI selection, source navigation and acknowledged checklist writes. Co-design documents define information needs; only patient records establish patient facts. Current product rules supersede older workshop component and interaction suggestions.

## Information Templates

### Selection rule

Choose a template for the user’s information need, not only for the shape of the input data. Use existing library layouts and category colors; no custom AI-generated component types. Card IDs and record IDs provide stable identity across updates.

Do not hardcode a patient, clinical topic, source label or database field to a particular card or component. Select by communication purpose and actual available facts. Numeric measurements may suit Metric Grid, concise comparable attributes may suit Info Row, informational points may suit List, user actions suit Checklist, and ordered progress or changes suit Tracker. These are selection criteria, not fixed topic lookup tables. A card may combine Info Row and List sections when each part serves its proper purpose; preserve the approved hierarchy and avoid duplicate facts.

### Info Row

Use Info Row for a meaningful label and a concise factual value, attribute or standalone status. Use one label and at most two data fields; a status pill counts as a data field. The optional position below the value is reserved for a source-backed status, not narrative explanation. Do not create a generic filler value such as History.

Keep fields and alignment consistent; include column headers when necessary. Reduce to one data field when space or content requires it. Wrap text without shrinking or hiding essential information.

### List

Use List for several related informational points. Each actual finding, medication, instruction or informational point belongs in the primary item text. Do not use a source column name as a wrapper followed by a long paragraph. An item permits at most two optional supporting lines: one concise detail and one date/time. Use a complete, concise phrase, retaining clinically material qualifiers. Related points may combine into one meaningful short sentence; do not force arbitrary word counts.

Use bullets unless order is meaningful. Semantic icons are not checkboxes. Align wrapped lines with their text and keep essential context visible.

### Metric Grid

Use for scanning several current numeric measurements or summary states. Each tile contains label, value, unit when applicable and its EHR measurement time.

Use two columns and add rows for more than four metrics: 2 × N. Do not force an empty tile when the final count is odd. Reflow only as needed for usable layout.

Use a shared measurement time only when it actually applies to every displayed value. A missing measurement is not zero.

### Updates Summary

Create Updates Summary only when more than one card has a new update. Place it at the top and summarize the actual changes across those cards. Each summary item links to the affected card and its supporting source records. Do not generate an always-present summary card.

Use short paragraphs when context would be lost in separate bullets; use a List for independent points. Display selected content directly rather than introducing an optional hidden-details slot.

Mark only changed fields/items with the approved yellow fill and ink. Updated cards use a 2 px yellow outline and stronger glow. Hover alone never acknowledges an update. After a user opens or clicks to review a card, leaving or collapsing that card clears its update styling but keeps the updated data. Track summary-link visits separately; dismiss the summary after all its destinations have been followed. A new update resets the affected review state.

### Checklist and EHR synchronization

Use for specific actions. Each item describes one clear task; split partially completed work into separate tasks where possible. Include owner, deadline or explanation only when supplied.

The intended product synchronizes checklist state between the EHR and sidebar. A user action may request completion or reversal; the AI must never autonomously complete a task.

Only show successful synchronization after EHR acknowledgement. While pending or failed, keep the state explicit. The prototype may simulate this integration, but must not imply that a real EHR was updated.

Keep the timestamp slot limited to a supplied date and time. Preserve the verified action origin via Sidebar or via EHR as separate action metadata; do not insert origin labels or explanations into the timestamp slot. The production synchronization must provide action origin and acknowledgement. The standalone component changes checklist state only after the host acknowledgement callback succeeds. Without a connected callback, keep the state unchanged and report that acknowledgement is pending.

Compute completed and total counts from the item states. Do not let an independently generated count disagree with the checklist.

## Charts Tracker and Data Integrity

### Charts and expanded metrics

Expand a selected metric into a chart using actual supplied readings. Line charts show change over time; bars compare totals or counts in explicit intervals. Bar scales begin at zero.

Keep template typography, colors and structure fixed. Compute axis range, readable ticks and plotted positions from validated units, values and timestamps. Space time-series points by elapsed time, not by record index.

Retain missing-data gaps. A metric with fewer than two valid recorded readings cannot expand to a trend chart. Never fabricate a second point, interpolate a missing reading or invent a reference range. Connect valid chronological readings with lines, leaving explicit missing-data gaps disconnected. Different-unit series require an approved separate scale.

An expanded chart occupies the area of a 2 × 2 metric block. The other three metrics in that block temporarily shrink/move out of view; later metrics remain visible below and move downward. Restore original order when the chart closes.

For a selected metric in a final group containing fewer than four tiles, extend the chart expansion area upward to provide the intended 2 × 2 footprint. Treat other tiles occupying that footprint as temporarily displaced and restore them on collapse. Metrics outside the expansion footprint remain in the layout. Exact grouping for later full groups and any one-column layout remains to be specified.

### Tracker and calendar

Tracker shows meaningfully ordered steps, events or documented changes. Distinguish completed, in-progress and pending stages, and planned steps from occurred events. Use dates/times only when supplied.

Keep the tracker horizontal, enable horizontal scrolling and initially bring the current stage into view, preferably near the center. Show adjacent nodes where possible. Standalone statuses use Info Row + Status Pill; actionable tasks use Checklist.

Calendar includes the displayed month, navigation, a consistent week layout, distinct today/selected-date states, event indicators and selected-day details. Derive dates and weekdays from the supplied event data.

Expandable metric tiles have a purple outer glow on hover. On checklist cards, hide the progress ring with opacity zero while the action control is shown; restore it after the menu is closed and the pointer leaves. Preserve its layout space. Closing a stacked card dismisses a transient action menu.

### Grounding and single-field data states

Every patient fact must exist in the chart snapshot and cite directly supporting record IDs. No source, no patient fact. No inference, estimates or general medical knowledge presented as recorded patient data.

For an individual missing field, distinguish Not found, Not yet retrieved and Retrieval failed. Use the state that corresponds to the actual data/request result.

An entire card with no usable data is omitted; no separate empty/error card design is required now. Communicate source failures through retrieval feedback instead of silently presenting them as absence of clinical information.

### Time labels and boundaries

Keep visible timestamp slots to dates and times only; no earlier snapshot, Recorded, Measured, Completed or explanatory phrases inside those slots. Preserve measurement time, source-update time, retrieval time and task-action time as distinct metadata roles. Use the appropriate EHR-recorded time for each field. Never substitute system retrieval time for the clinical event time. If several roles must be displayed, label their separate fields consistently.

The sidebar supports the nurse. It does not recommend treatment, suggest doses, decide discharge safety, or autonomously place, sign or cancel orders. User-triggered checklist synchronization is permitted only under the synchronization rules above.

## Category Color Rules

Each card has one category based on the complete set of information it organizes and the purpose of that information. Category selection is independent of component selection: the same Checklist, Info Row or other approved template can serve different categories. Multiple cards may share a category.

### Fixed category color pairs

Apply the dark color to the category label at the upper left and the light color to the glow at the upper right. The following pairs are fixed; neither color is chosen independently.

| Category | Label dark color | Glow light color |
|---|---|---|
| Patient Background | #DE4690 | #FFE5F3 |
| Clinical Status & Safety | #175190 | #D5E9FF |
| Treatment & Care | #566B32 | #E5F8BF |
| Education & Support | #B65537 | #FFE9D7 |
| Discharge & Coordination | #7500C0 | #E6DCFF |
| Updates & Changes | #D49900 | #FFF9B4 |

### Selection and rendering responsibilities

The AI returns one approved category identifier with each card. The renderer looks up that category and applies both colors together. The AI must not invent colors, mix colors from different categories or infer category from an example card’s color.

The template controls glow placement, gradient shape and opacity. Preserve those design settings; the light hex value alone does not define the complete glow effect. Category color does not recolor every element inside the card.

Status pills, warnings, task states, chart series and shared controls retain their own approved color rules. A category color is not an indicator of urgency, completion or clinical severity.

Retain colored examples in the UI Library. Implement the category label and glow as replaceable category color roles, so a reusable template can receive any of the six approved color pairs. Alternative colors in demonstration examples are not additional category mappings.

The current design assumes that a card’s content can be assigned to one category. Test this with the persona data. If a card cannot be classified clearly, flag the case for review of card grouping or category definitions rather than inventing a new category or arbitrary fallback color.

### Card actions

Use the supplied radial menu assets. Pin or Lock replaces the dots at the same location and remains visible outside hover; clicking it again removes the state. Do not add Pinned or Locked text labels at the card upper left. Pin or Lock still blocks dragging while Freeze does not.

### Sources

Display one Source sentence in each expanded card footer. List all distinct source documents/sections actually cited by the card, deduplicated by stable source identity. Each source name is a separate inline link: only the hovered or focused link is underlined, and clicking it opens the corresponding records. Preserve natural wrapping when needed; do not turn each source into a card or visually separated button. Never invent document names. Use actual EHR source titles, document IDs and record IDs supplied by the host. Do not include demonstration source names or fabricate source metadata.

### EHR tag and launcher

Place the aida tag in the EHR tab row and the launcher logo in the EHR toolbar. Their surrounding background belongs to the EHR. Do not place a full sidebar-colored strip behind the tag. The tag does not consume Screen View height. Clicking the tag opens/selects aida; its cross closes it. The EHR logo can reopen it. Closing retains the current patient sidebar session.

The tag uses the approved selected, unselected and yellow update states. Transition gradually into yellow rather than changing abruptly. Opening aida clears the yellow tag indication immediately, independently of per-card and summary review. Use Figma node 546:2882 for the launcher: a 26 by 21 px white wrapper with 8 px radius and the prescribed cropped, slightly rotated logo.

### Screen View sizing

Retain the original patient-header sizing with a 24 px Rajdhani Bold name. The fixed bottom bar is 60 px high. Body dimensions follow the containing EHR region. Notices, regeneration progress and fixed controls reserve layout space by reducing the scroll viewport; do not shrink its card contents, fonts or charts. Card padding is 24 px and checklist task spacing is 16 px. Use Rajdhani Bold for headings and major data and Barlow for body text.

## Implementation and handoff

Deliver the aida runtime component folder and this Rules document. Preserve its modules, CSS, local fonts, required image/SVG assets, runtime manifest and English integration instructions. The runtime package does not include an operation console, demonstration patient database, historical Figma exports, poster artwork, backups or QA outputs.

The EHR owns patient selection, active tab context, database access and host placement. The renderer owns approved layout, category color lookup, animation and user interaction. The future AI selector receives the current source records and information needs and returns approved card data with supporting record IDs; do not treat reference layer names as executable bindings.

The runtime exports a directly mounted sidebar component with Shadow DOM isolation, plus the EHR-owned aida tag and launcher. It includes the accepted Hi-fi appearance, animations and interaction logic. No console or iframe is required. The EHR supplies current records and approved card composition through the documented callbacks. Never substitute fixture facts when external data is unavailable.

The standalone component contains no fictional patient database or fixed topic-to-card mapping, and no model API is connected. The EHR supplies source records and its selected card composition; it must disclose whether selection is actually performed by AI. Database querying, source navigation, acknowledged checklist writes and stage detection use the host integration. Native OS-window detachment still requires the EHR window system.

The additional Co-design findings about stage-specific order changes and newly requested information have not yet been supplied for this revision. Preserve existing documented context priorities without inventing that missing research matrix. Incorporate the supplied research later as evidence-based selection and ranking criteria, not fixed patient-to-card assignments.

Use the latest approved behavior in this document over older conflicting rules. Match the accepted Hi-fi visuals and motion. Do not elevate exploratory fixture mappings into product policy. The host provides source-grounded information and selection; the reusable component owns approved rendering and interaction behavior.
