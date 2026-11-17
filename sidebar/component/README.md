# aida sidebar component

This folder is the runtime sidebar, not a demonstration page. It contains the Hi-fi UI, animations and interaction logic. It has no control console, iframe, fictional patient database, fixture selector or application startup page. It mounts directly into your existing EHR DOM and uses Shadow DOM to isolate its styles and events. No framework or build tool is required.

## Copy and mount

Copy the entire `aida-component` folder into your EHR project's public/module assets. Keep its relative file paths. Add three slots to your existing EHR layout: one for the right-side panel, one in the EHR tab row, and one for the toolbar launcher. Their parent regions remain part of your EHR.

```html
<!-- Place these slots in the corresponding parts of your existing EHR. -->
<div id="aida-tab-slot"></div>
<div id="aida-logo-slot"></div>
<!-- This slot's parent is the EHR content region: position: relative and a definite height. -->
<div id="aida-panel-slot"></div>
```

```js
import { mountAida } from '/aida-component/aida.js';

const aida = await mountAida({
  panelContainer: document.querySelector('#aida-panel-slot'),
  tagContainer: document.querySelector('#aida-tab-slot'),
  launcherContainer: document.querySelector('#aida-logo-slot'),

  // Connect your EHR database and AI selection service here.
  // The URL below is an example endpoint, not a service included in this package.
  composeSidebar: async (request, { signal, report }) => {
    report('Retrieving patient records ...');
    const response = await fetch('/your-ehr-api/aida/compose', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal
    });
    if (!response.ok) throw new Error('Could not retrieve the current patient records');
    return response.json();
  },

  onSourceNavigate: ({ patientId, recordIds }) => {
    // Replace with the existing EHR record-opening function.
    ehr.openSourceRecords(patientId, recordIds);
  },

  onChecklistChange: async request => {
    // Return only after the EHR acknowledges the change.
    return ehr.updateChecklist(request);
    // Response shape: { done: true, timestamp: '2026-11-16T18:00:00Z', origin: 'Sidebar' }
  },

  onError: error => console.error(error)
});

// Use the active patient and context from your EHR, never fixed example IDs.
await aida.load({
  patientId: ehr.activePatientId,
  context: 'overview',
  stage: ehr.confirmedStageIndex
});

// Wire the existing EHR events to these methods.
// EHR tab changes: await aida.setContext('overview' | 'discharge');
// EHR patient changes: await aida.load({ patientId, context, stage });
// Proposed care-stage changes: aida.proposeStage(proposedIndex);
// EHR source changes: aida.setData(currentValidatedPayload);
// EHR view unmount: aida.destroy();
```

Use the same mount call from a React/Vue lifecycle after the container elements exist, and call `destroy()` during cleanup. No separate sidebar UI implementation is required.

## What is already inside

The component owns the card templates, local fonts, category label/glow colors, metric expansion and line charts, checklist progress, horizontal tracker, calendar, Source sentence with independent links, radial Pin/Lock/remove actions, locked/pinned ordering, drag sorting, Wallet stacking and multiple open cards, fixed bottom bar, Add Card selection overlay, Freeze and confirmation behavior, regeneration motion, five radar pulses, changed-field marking, conditional Updates Summary and review acknowledgement. The tag and launcher are mounted in your EHR slots and stay synchronized with the panel. The wrapper includes the 33–50% resize handle.

Freeze pauses automatic composition changes; manual add/remove/restore/reorder and card actions remain available. A checklist click requires your acknowledgement callback before its state changes. Without that callback the component requests the action and displays that acknowledgement is pending; it never pretends to save to an EHR.

## What the EHR supplies

Provide the active patient/context, source records and approved card inputs from your database and selector through `composeSidebar` or `setData`. The component does not contain API keys, a model implementation, clinical facts, a hardcoded patient list or a topic-to-card mapping. Your selector follows the accompanying Rules, then chooses approved components based on content. Source navigation and actual database writes use your existing EHR functions.

A data-provider failure retains the current display and reports the failure. Switching patient IDs immediately clears the previous patient's content and cancels its in-flight request. Late responses cannot restore the previous patient's display. Freeze never carries into a different patient session.

## Data payload

The provider returns `{ patient, stages, stage, context, cards, optionalCards }`.

- `patient`: `{ id, name, mrn }`, all nonempty strings.
- `stages`: ordered source snapshots. Each has `label`, optional ISO `date`, and `records`. Each record has a unique `id`, `label` and `value`. Supply actual `sourceDocumentId`, `sourceTitle`, `timestamp`, `date`, `section`, `status` and related metadata where applicable. No future snapshot record can be cited by a current card.
- `stage`: current zero-based snapshot index. `context`: `overview` or `discharge`.
- `cards`: approved inputs with stable `id`, meaningful `title`, `category`, `type` and nonempty `sourceIds`. Categories: `background`, `clinical`, `care`, `education`, `discharge`, `updates`. Types: `info`, `list`, `metric`, `checklist`, `tracker`, `calendar`. Source IDs must resolve to supplied records. Preserve all requested `lockedCardIds` in a regeneration response.
- `optionalCards`: source-backed additional cards for Add Card. Included cards are hidden from this list. The selector is responsible for avoiding overlapping facts and card duplicates.

Template-specific inputs:

- Info Row: `rows: [{ label, value, status?, sourceId }]`. Without rows, generic record label/value pairs are used; there is no medical-topic parser.
- List: `items: [{ title, detail?, date?, sourceId }]`. Use concise source-backed phrases. Without items, generic record values become primary text. A combined Info Row/List card may supply `listRecords` and `listItems`, each linked to its cited records.
- Metric Grid: `metrics: [{ key, label, value, unit, date, time?, series: [{ value, date, time?, timestamp?, id }] }]`. The latest displayed value and series must be validated against their cited records. One reading cannot expand. The approved `bp` series format supports paired systolic/diastolic values; do not combine incompatible units.
- Checklist: `tasks: [{ id, title, done, sourceId }]`. `done` is a boolean from the EHR. Completion acknowledgements require a boolean `done`; supply the actual action timestamp and origin when available.
- Tracker: `nodes: [{ label, status, statusLabel?, date?, sourceId }]`. Status is `completed`, `in-progress` or `pending`. Supply real documented states; the component does not infer clinical milestone completion from a stage index.
- Calendar: `events: [{ title, date, status?, sourceId }]`, using supplied ISO dates. It does not invent appointment dates, booking confirmation or a fixed year.

Source-ID validation prevents missing/future citations. The EHR/selector must also validate that each displayed fact actually agrees with its cited record; the renderer cannot establish clinical truth just from an ID.

## API and lifecycle

- `load(request)`: request initial/current data through `composeSidebar`. A different patient ID starts a clean session immediately.
- `setData(payload)`: supply a current validated composition directly. Use `proposeStage()` and confirmation before applying a newly detected clinical stage. New source-backed field changes are marked and summarized.
- `setContext(context)`: request new composition unless frozen.
- `proposeStage(index)`: open the dynamic care-stage notice; during Freeze it retains the proposal for the Unfreeze confirmation. Supply the named snapshot in `stages` first.
- `open()`, `close()`, `setActive(boolean)`: EHR visibility/focus controls. Opening clears the yellow tag only; it does not mark card updates as read.
- `cancel()` (aida patch): stop a running composition and keep the cards shown before it. Returns false when none was running. The host calls it when the sidebar is closed or hidden.
- `resize(percent)`: clamp the panel to 33–50% of the EHR content region.
- `getState()`, `getCards()`, `subscribe(callback)`: observe current state. `subscribe` returns an unsubscribe function.
- `destroy()`: cancel requests, remove event listeners, unmount the component/tag/launcher and restore the panel's previous inline layout.

Your EHR content region must have `position: relative` and a definite height. By default `mountAida` positions the panel at the right with 33% width and provides resizing. Pass `manageLayout: false` if your EHR already owns split-pane sizing. If only a panel is needed, call `mountAidaSidebar(container, options)` and manage the tag, launcher, visibility and outer layout yourself.

The component has no native OS-window detachment implementation. If your EHR supports a detached window, mount another component in that window, transfer the current source data and explicitly preserve the intended session state at the EHR integration layer. This package does not claim that a same-page preview is a real detached window.

Serve the files through your EHR's HTTP server. Do not use `file://`. Preserve the module, CSS, font, image and manifest paths. The entry point determines its asset directory from its own module URL; an `assetBase` URL can override it.
