import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { NurseContext } from '@app/contracts';
import { fetchRetry } from './fetchRetry';
import { composeEventSchema, workflowOf, type CardsResponse, type PayloadRecord, type SidebarPayload } from '@app/contracts/sidebar';

// The AI sidebar is the design team's aida component (sidebar/component), served by the sidebar
// server and imported here at runtime, so the EHR never builds against sidebar code. The EHR owns
// placement (its own aida tab, which moves like any other, the launcher in the toolbar, and the
// panel in whichever pane holds the tab),
// the open tab, source navigation and checklist writes; the sidebar server owns the data and the AI.

const sidebarUrl = (import.meta.env.EHR_WEB_SIDEBAR_URL ?? 'http://localhost:3002').replace(/\/$/, '');
// The aida mark, shown on the EHR's own aida tab
export const aidaLogoUrl = `${sidebarUrl}/aida-component/assets/ehr-logo-546-2882.png`;
// How long the nurse stays on a tab before the sidebar regenerates for it
const settleMs = 300;

export type AidaState = { patientId: string; stage: number; shownStage: number; open: boolean; selected: boolean; updated: boolean; frozen: boolean; loading: boolean };
type AidaController = {
  load: (request: { patientId: string; context: string; tab: NurseContext }) => Promise<void>;
  setContext: (context: string, tab: NurseContext) => Promise<void>;
  proposeStage: (index: number) => void;
  open: () => void;
  close: () => void;
  setActive: (active: boolean) => void;
  // Stops a running composition; false when none was running
  cancel: () => boolean;
  // A task the nurse changed in the EHR itself, shown as their action rather than an update
  setTask: (taskId: string, done: boolean, timestamp?: string | null) => void;
  // The chart changed while frozen: Unfreeze regenerates instead of only releasing Freeze
  markStale: () => void;
  getState: () => AidaState;
  subscribe: (callback: (state: AidaState) => void) => () => void;
  destroy: () => void;
};
type ComposeRequest = { patientId: string; context: 'overview' | 'discharge'; tab: NurseContext | null; stage: number; initial: boolean; lockedCards: { id: string; title: string; about: string }[]; removedCardIds: string[] };
type CardsRequest = { patientId: string; context: 'overview' | 'discharge'; tab: NurseContext | null; stage: number; topics: string[]; existingCards: { id: string; title: string; about: string }[]; signal: AbortSignal };
type TaskAck = { done: boolean; timestamp: string; origin: 'Sidebar' };
// A row of the first load's retrieval list: one per step the sidebar server reports
type RetrievalItem = { topic: string; state: 'active' | 'done'; result?: string; activeResult?: string };
type Report = (status: string | { stage: number; label: string } | { items: RetrievalItem[] }) => void;

// The first load's retrieval list, built from the server's actual progress: patient records, the care
// stage, organizing for the tab, and each card as it is prepared. The step in progress stays last.
function retrievalList(report: Report) {
  const items: RetrievalItem[] = [];
  const show = () => report({ items: items.map((item) => ({ ...item })) });
  const finish = (topic: string, result: string) => {
    const item = items.find((entry) => entry.topic === topic);
    if (item) Object.assign(item, { state: 'done', result });
  };
  const start = (topic: string, activeResult: string) => {
    if (!items.some((entry) => entry.topic === topic)) items.push({ topic, state: 'active', activeResult });
  };
  // Keeps the step in progress at the end of the list, below the finished ones
  const activeLast = () => items.sort((a, b) => Number(a.state === 'active') - Number(b.state === 'active'));
  show();
  return {
    progress(message: string) {
      if (/^Retrieving patient records/.test(message)) start('Patient records', 'Retrieving...');
      else {
        finish('Patient records', 'Retrieved');
        if (/^Identifying care stage/.test(message)) start('Care stage', 'Identifying...');
        else if (/^Organizing information/.test(message)) start('Information for this tab', 'Organizing...');
        else {
          const prepared = message.match(/^Prepared (.+)$/);
          if (prepared) items.push({ topic: prepared[1], state: 'done', result: 'Prepared' });
        }
      }
      activeLast();
      show();
    },
    stage(label: string) {
      finish('Patient records', 'Retrieved');
      if (items.some((entry) => entry.topic === 'Care stage')) finish('Care stage', label);
      else items.push({ topic: 'Care stage', state: 'done', result: label });
      activeLast();
      show();
    },
    done() {
      for (const item of items) if (item.state === 'active') Object.assign(item, { state: 'done', result: 'Done' });
      show();
    },
  };
}

type Options = {
  patientId: string | null;
  tab: NurseContext;
  // Demo mode asks the sidebar server's rule-built views instead of a model
  demo: boolean;
  onOpenSource: (location: NurseContext, recordId?: string) => void;
  // Writes a checklist task to the EHR and returns it as saved
  onToggleTask: (taskId: string, completed: boolean) => Promise<{ completed: boolean; completedAt: string | null }>;
  onError: (message: string) => void;
};

const sameTab = (a: NurseContext | undefined, b: NurseContext) => a?.activity === b.activity && (a.subtab ?? null) === (b.subtab ?? null);

const nodeOf = (className: string) => {
  const node = document.createElement('div');
  node.className = className;
  return node;
};

export function useAida({ patientId, tab, demo, onOpenSource, onToggleTask, onError }: Options) {
  // Created once and moved into whichever slot is on screen, so the component survives the compare
  // pane closing and the toolbar re-rendering
  const [nodes] = useState(() => ({ panel: nodeOf('aida-panel-slot'), launcher: nodeOf('aida-launcher-slot') }));
  const [aida, setAida] = useState<AidaController | null>(null);
  // Bumped by reset(): the component is mounted again, with nothing from the previous session
  const [session, setSession] = useState(0);
  const [state, setState] = useState<AidaState | null>(null);
  const latest = useRef({ patientId, tab, demo, onOpenSource, onToggleTask, onError });
  latest.current = { patientId, tab, demo, onOpenSource, onToggleTask, onError };
  // Every record the component may link to, for source navigation
  const records = useRef(new Map<string, PayloadRecord>());
  const lastPayload = useRef<SidebarPayload | null>(null);
  // The stage last proposed per patient, so unchanged evidence doesn't prompt twice
  const proposed = useRef(new Map<string, number>());
  // A tab a source link opened: the sidebar stays on what it showed until the nurse moves on
  const sourceTab = useRef<NurseContext | null>(null);
  const pendingTab = useRef(false);
  // A composition stopped because the sidebar was closed or hidden, to ask for again when it's shown
  const interrupted = useRef(false);
  // The patient and tab of the composition asked for last, to tell whether a running one is outdated
  const requested = useRef<{ patientId: string; tab: NurseContext } | null>(null);
  // The stage check after a checklist write, stopped when the nurse switches patients
  const stageCheck = useRef<AbortController | null>(null);
  // A patient whose chart changed while the sidebar couldn't act on it yet (hidden or busy)
  const staleData = useRef<string | null>(null);
  // The next composition detects the stage itself instead of using the confirmed one: set when a
  // composition restarts because the chart changed under it, so it finishes without a prompt
  const detectNext = useRef(false);
  useEffect(() => () => stageCheck.current?.abort(), [patientId]);

  const api = (path: string) => `${sidebarUrl}/api/sidebar${latest.current.demo ? '/demo' : ''}${path}`;
  const remember = (list: PayloadRecord[]) => list.forEach((record) => records.current.set(record.id, record));

  useEffect(() => {
    let cancelled = false;
    let mounted: AidaController | null = null;
    import(/* @vite-ignore */ `${sidebarUrl}/aida-component/aida.js`).then(async ({ mountAida }) => {
      if (cancelled) return;
      mounted = await mountAida({
        panelContainer: nodes.panel,
        // No tag: the EHR shows aida as one of its own tabs
        launcherContainer: nodes.launcher,
        // The EHR's compare pane owns the width (33–50% while aida shows)
        manageLayout: false,
        // Screenshot build: ?poster keeps the sidebar's loading bar on screen
        showProgress: new URLSearchParams(window.location.search).has('poster'),
        composeSidebar: async (request: ComposeRequest, { signal, report }: { signal: AbortSignal; report: Report }) => {
          const list = retrievalList(report);
          const detect = detectNext.current;
          detectNext.current = false;
          const response = await fetchRetry(api(`/patients/${encodeURIComponent(request.patientId)}/compose`), {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ context: request.context, tab: request.tab ?? latest.current.tab, stage: request.initial || detect ? null : request.stage, lockedCards: request.lockedCards, removedCardIds: request.removedCardIds }),
            signal,
          });
          if (!response.body) throw new Error('Could not retrieve the current patient records');
          // One JSON line per event: progress, then the payload or an error
          const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
          let buffer = '';
          for (;;) {
            const { value, done } = await reader.read();
            buffer += value ?? '';
            const lines = buffer.split('\n');
            buffer = done ? '' : lines.pop()!;
            for (const line of lines.filter(Boolean)) {
              const event = composeEventSchema.parse(JSON.parse(line));
              if (event.event === 'progress') {
                report(event.message);
                list.progress(event.message);
              }
              // The header shows the detected stage while the cards are still being written
              else if (event.event === 'stage') {
                report({ stage: event.stage, label: event.label });
                list.stage(event.label);
              }
              else if (event.event === 'error') throw new Error(event.error);
              else {
                list.done();
                lastPayload.current = event.payload;
                remember(event.payload.stages.flatMap((stage) => stage.records));
                return event.payload;
              }
            }
            if (done) throw new Error('Could not retrieve the current patient records');
          }
        },
        requestCards: async (request: CardsRequest) => {
          const response = await fetchRetry(api(`/patients/${encodeURIComponent(request.patientId)}/cards`), {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ context: request.context, tab: request.tab ?? latest.current.tab, stage: request.stage, topics: request.topics, existingCards: request.existingCards }),
            // Cancel in the sidebar drops the request, which stops the server's model calls
            signal: request.signal,
          });
          if (!response.ok) throw new Error('Could not retrieve the selected information');
          const result = await response.json() as CardsResponse;
          remember(result.records);
          return result;
        },
        onSourceNavigate: ({ recordIds }: { patientId: string; recordIds: string[] }) => {
          const cited = recordIds.map((id) => records.current.get(id)).filter((record): record is PayloadRecord => Boolean(record));
          if (!cited.length) return;
          const { location } = cited[0];
          // Select the record itself when the link names exactly one that can be selected
          const recordId = cited.length === 1 ? cited[0].recordId : undefined;
          sourceTab.current = location;
          latest.current.onOpenSource(location, recordId);
        },
        // Only an EHR acknowledgement changes the sidebar's checklist
        onChecklistChange: async ({ taskId, done }: { taskId: string; done: boolean }): Promise<TaskAck> => {
          const saved = await latest.current.onToggleTask(taskId, done);
          void checkStage();
          return { done: saved.completed, timestamp: saved.completedAt ?? new Date().toISOString(), origin: 'Sidebar' };
        },
        onError: (error: Error) => latest.current.onError(error.message),
      });
      if (cancelled) return mounted?.destroy();
      // Closed until the nurse opens it, so nothing is composed for a sidebar nobody looks at
      mounted!.close();
      setAida(mounted);
    }).catch((error: Error) => latest.current.onError(`The AI sidebar could not load: ${error.message}`));
    return () => {
      cancelled = true;
      mounted?.destroy();
      setAida(null);
    };
  }, [nodes, session]);

  // The component can show itself before React re-renders (its own launcher), so the patient is
  // checked as it reports the change too; a microtask still runs before the screen is painted
  useEffect(() => aida?.subscribe((next) => {
    setState({ ...next });
    if (next.open && next.selected) queueMicrotask(() => syncPatient.current());
  }), [aida]);

  // Proposes the stage the chart points to when it differs from the one shown, once per change. When
  // the chart points back to the stage shown, an earlier proposal is withdrawn.
  const propose = (detected: number) => {
    if (!aida) return;
    const current = aida.getState();
    if (current.loading) return;
    if (detected === current.shownStage) {
      proposed.current.delete(current.patientId);
      if (current.stage !== current.shownStage) aida.proposeStage(detected);
      return;
    }
    if (proposed.current.get(current.patientId) === detected) return;
    proposed.current.set(current.patientId, detected);
    aida.proposeStage(detected);
  };
  const afterCompose = () => {
    if (lastPayload.current) propose(lastPayload.current.detectedStage);
  };
  // The stage the chart points to now, or null when the check failed or was overtaken
  async function detectStage(id: string) {
    stageCheck.current?.abort();
    const abort = new AbortController();
    stageCheck.current = abort;
    try {
      const response = await fetchRetry(api(`/patients/${encodeURIComponent(id)}/stage`), { signal: abort.signal });
      if (!response.ok || latest.current.patientId !== id) return null;
      return ((await response.json()) as { stage: number }).stage;
    } catch {
      return null;
    }
  }
  // After a checklist write the chart has changed; the stage may have too. A failed check leaves the
  // proposal to the next composition.
  async function checkStage() {
    const id = latest.current.patientId;
    if (!id) return;
    const detected = await detectStage(id);
    if (detected !== null) propose(detected);
  }
  // The chart changed in the EHR (the demo's stage menu). The stage is checked again in the background:
  // a new one is proposed, and the Regenerate it offers brings in the new data, marking what changed.
  // At the same stage nothing changes on screen; the new data comes with the next regeneration (a tab
  // change, or Unfreeze).
  async function refreshData() {
    const id = staleData.current;
    staleData.current = null;
    if (!aida || !id || latest.current.patientId !== id) return;
    const detected = await detectStage(id);
    const current = aida.getState();
    if (detected === null || latest.current.patientId !== id || current.patientId !== id) return;
    if (current.loading) {
      staleData.current = id;
      return;
    }
    propose(detected);
  }
  const chartChanged = (id: string) => {
    proposed.current.delete(id);
    if (!aida) return;
    const current = aida.getState();
    // A composition still running for this patient read the old chart: it is stopped and started
    // again for the same tab, at the stage the new chart points to, so there is nothing to ask after
    if (current.loading && requested.current?.patientId === id) {
      if (aida.cancel()) {
        interrupted.current = true;
        detectNext.current = true;
      }
      return;
    }
    // Another patient's session: this patient's chart is read fresh when they are shown
    if (current.patientId !== id) return;
    // Unfreeze regenerates for the new data rather than only releasing Freeze
    aida.markStale();
    // Checked once the sidebar is shown and settled; a composition still running finishes first
    staleData.current = id;
    if (current.open && current.selected && !current.loading) void refreshData();
  };
  // The nurse changed a task in the EHR itself
  const taskChanged = (taskId: string, done: boolean, timestamp: string | null) => {
    if (!aida || aida.getState().patientId !== latest.current.patientId) return;
    aida.setTask(taskId, done, timestamp);
    void checkStage();
  };

  // Loads the patient once the sidebar is shown: switching patients starts a new session, which stops
  // everything the previous patient's session was running. Before the screen is painted, so the
  // previous patient's cards never show beside the new patient.
  const shown = Boolean(state?.open && state.selected);
  const syncPatient = useRef(() => {});
  syncPatient.current = () => {
    const id = latest.current.patientId;
    if (!aida || !id) return;
    const current = aida.getState();
    // Shown, holding another patient, and not already loading this one
    if (!current.open || !current.selected || current.patientId === id || (current.loading && requested.current?.patientId === id)) return;
    sourceTab.current = null;
    requested.current = { patientId: id, tab: latest.current.tab };
    aida.load({ patientId: id, context: workflowOf(latest.current.tab), tab: latest.current.tab }).then(afterCompose, () => {});
  };
  useLayoutEffect(() => syncPatient.current(), [aida, shown, patientId]);

  // Follows the nurse's tab once it settles, and the latest tab always wins: a composition still
  // running for an earlier tab is cancelled, including a patient's first load. A tab a source link
  // opened is skipped. A change while the sidebar is closed or hidden waits until it is shown, so
  // nothing is composed for a sidebar nobody looks at.
  const applyTab = () => {
    const id = latest.current.patientId;
    if (!aida || !id) return;
    const current = aida.getState();
    const loadingThis = current.loading && requested.current?.patientId === id;
    // Another patient's session: the load effect above starts this patient's
    if (current.patientId !== id && !loadingThis) return;
    if (!current.open || !current.selected) {
      pendingTab.current = true;
      return;
    }
    pendingTab.current = false;
    const next = latest.current.tab;
    if (current.loading) {
      if (sameTab(requested.current?.tab, next)) return;
      aida.cancel();
    }
    requested.current = { patientId: id, tab: next };
    // A first load that was cancelled starts again; otherwise the tab changes, and Freeze holds it
    const composing = aida.getState().patientId === id ? aida.setContext(workflowOf(next), next) : aida.load({ patientId: id, context: workflowOf(next), tab: next });
    composing.then(afterCompose, () => {});
  };
  useEffect(() => {
    const source = sourceTab.current;
    if (source && source.activity === tab.activity && (!source.subtab || source.subtab === tab.subtab)) return;
    sourceTab.current = null;
    const timer = window.setTimeout(applyTab, settleMs);
    return () => window.clearTimeout(timer);
  }, [aida, tab.activity, tab.subtab]);
  // Closing or hiding the sidebar stops a composition in progress. When it's shown again it asks for
  // the current tab's view, which the sidebar server answers from its cache when it has one.
  useEffect(() => {
    if (aida && !shown && aida.cancel()) interrupted.current = true;
  }, [aida, shown]);
  useEffect(() => {
    if (!aida || !state || state.loading || !shown) return;
    if (interrupted.current) {
      interrupted.current = false;
      pendingTab.current = false;
      const current = aida.getState();
      const { patientId: id } = latest.current;
      // A new patient is loaded by the effect above
      if (!id || current.loading || (current.patientId && current.patientId !== id)) return;
      sourceTab.current = null;
      requested.current = { patientId: id, tab: latest.current.tab };
      aida.load({ patientId: id, context: workflowOf(latest.current.tab), tab: latest.current.tab }).then(afterCompose, () => {});
    } else if (staleData.current && staleData.current === latest.current.patientId) {
      pendingTab.current = false;
      void refreshData();
    } else if (pendingTab.current) applyTab();
  }, [state?.loading, shown]);

  // The demo's Reset: a new sidebar, closed, that knows nothing of the previous one
  const reset = () => {
    stageCheck.current?.abort();
    proposed.current.clear();
    staleData.current = null;
    interrupted.current = false;
    detectNext.current = false;
    pendingTab.current = false;
    requested.current = null;
    sourceTab.current = null;
    setState(null);
    setSession((value) => value + 1);
  };

  return { aida, state, nodes, shown, chartChanged, taskChanged, reset };
}

// Puts one of the component's nodes into the React tree here
export function AidaSlot({ node, className }: { node: HTMLElement; className?: string }) {
  const host = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    host.current?.append(node);
    return () => node.remove();
  }, [node]);
  return <span ref={host} className={className} />;
}
