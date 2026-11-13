import { useEffect, useRef, useState, type FormEvent } from 'react';
import { RefreshCw, Snowflake, Sparkles } from 'lucide-react';
import type { NurseContext, OpenSourceMessage } from '@app/contracts';
import { dischargeStageLabels, dischargeStageSchema, moduleResponseSchema, sidebarErrorSchema, type ChartSource, type ModuleIntent, type StageAssessment } from '@app/contracts/sidebar';
import type { UiComponent } from '@app/sidebar-catalog';
import { EmptyState } from '@app/ui';
import { DebugPanel } from './DebugPanel';
import { logDebug, useDebugStream } from './debugLog';
import { stamp, type OpenSource, type Tools } from './GeneratedView';
import { ModuleCard, StackedCard } from './ModuleCard';
import { pageKeyOf, useModuleLayout, type ModuleLayout } from './useModuleLayout';
import { ehrOrigin, useNurseContext } from './useNurseContext';
import { useMarks } from './useMarks';
import { sidebarApi, useSidebarView } from './useSidebarView';

const patientId = new URLSearchParams(location.search).get('patientId');
logDebug('info', `Sidebar opened for ${patientId ?? 'no patient'}`);

const tabLabel = (context: NurseContext) => [context.activity, context.subtab].filter(Boolean).join(' / ');
// A source with no sub-tab matches whichever sub-tab the EHR opens by default
const isAt = (context: NurseContext, target: NurseContext) => context.activity === target.activity && (target.subtab === null || context.subtab === target.subtab);
const intentOf = (component: UiComponent): ModuleIntent => ({ id: component.module, title: component.title, about: component.about });

// The sidebar stops following the EHR while frozen. "manual" is the freeze button and holds until
// the nurse unfreezes; "source" is a source link, and lets go when the nurse goes anywhere but that source.
type Frozen = { reason: 'manual'; context: NurseContext } | { reason: 'source'; context: NurseContext; target: NurseContext };
// A module the nurse asked for, shown until the next view regenerates it
type Asked = { component: UiComponent; sources: Record<string, ChartSource> };

// The chart time the nurse had seen when they last had this patient open. Facts charted after it are
// marked new. Kept in this browser only; without storage, nothing is new until the chart changes.
const seenKey = (id: string | null) => `aida-sidebar-seen:${id}`;
function readSeen(id: string | null) {
  try {
    return id ? localStorage.getItem(seenKey(id)) : null;
  } catch {
    return null;
  }
}
function writeSeen(id: string | null, asOf: string) {
  try {
    if (id) localStorage.setItem(seenKey(id), asOf);
  } catch {
    // Storage is blocked; the baseline lasts until the sidebar reloads
  }
}

export function SidebarApp() {
  const context = useNurseContext();
  const [frozen, setFrozen] = useState<Frozen | null>(null);
  useEffect(() => {
    setFrozen((current) => (current?.reason === 'source' && !isAt(context, current.target) ? null : current));
  }, [context]);
  const viewContext = frozen?.context ?? context;
  const page = pageKeyOf(viewContext);
  const modules = useModuleLayout(patientId);
  const { pinned, hidden } = modules.forPage(page);
  const { locked, collapsed } = modules.layout;
  // Locked first, then this page's pinned ones; the model regenerates each with every view
  const kept = [...locked, ...pinned.filter((item) => !locked.some((lock) => lock.id === item.id))];
  const [seenThrough, setSeenThrough] = useState(() => readSeen(patientId));
  const { view, partial, loading, error, debug, refresh } = useSidebarView(patientId, viewContext, hidden, kept, seenThrough);
  // The first time the nurse opens this patient, what loads is the baseline; the chart time is saved
  // for next time, so their next session shows what was charted since
  useEffect(() => {
    if (!view) return;
    setSeenThrough((current) => current ?? view.asOf);
    writeSeen(patientId, view.asOf);
  }, [view]);
  const debugEnabled = useDebugStream(patientId);
  const [undo, setUndo] = useState<{ title: string; layout: ModuleLayout } | null>(null);
  const undoTimer = useRef<number | undefined>(undefined);
  const [asked, setAsked] = useState<Record<string, Asked>>({});
  const checks = useMarks('checks', patientId);
  const cleared = useMarks('cleared', patientId);

  const openSource: OpenSource = (location, recordId) => {
    const message: OpenSourceMessage = { type: 'aida:open-source', location, recordId };
    window.parent.postMessage(message, ehrOrigin);
    if (isAt(context, location) || frozen?.reason === 'manual') return;
    setFrozen((current) => ({ reason: 'source', context: current?.context ?? context, target: location }));
    logDebug('info', `Opened source ${tabLabel(location)}; sidebar paused on ${tabLabel(frozen?.context ?? context)}`);
  };
  const toggleFreeze = () => {
    setFrozen(frozen?.reason === 'manual' ? null : { reason: 'manual', context: viewContext });
    logDebug('info', frozen?.reason === 'manual' ? 'Sidebar unfrozen' : `Sidebar frozen on ${tabLabel(viewContext)}`);
  };

  const remove = (id: string, title: string) => {
    setUndo({ title, layout: modules.layout });
    modules.remove(page, id);
    window.clearTimeout(undoTimer.current);
    undoTimer.current = window.setTimeout(() => setUndo(null), 6000);
  };

  // Modules stream in: once the first arrives, the new tab's modules replace the previous tab's
  const streaming = Boolean(loading && partial?.components.length);
  const live = streaming ? partial : view;
  // Kept modules in the nurse's order, then the view's own picks; a module appears once
  const viewIds = live?.components.map((component) => component.module) ?? [];
  const order = [...new Set([...kept.map((item) => item.id), ...viewIds])].filter((id) => !hidden.includes(id) || locked.some((item) => item.id === id));
  const contentOf = (id: string): Asked | null => {
    const fromView = live?.components.find((component) => component.module === id);
    if (fromView && live) return { component: fromView, sources: live.sources };
    return streaming ? null : asked[id] ?? null;
  };

  const today = (view?.asOf ?? '').slice(0, 10);
  const cards = order.map((id) => {
    const content = contentOf(id);
    return { id, content, intent: content ? intentOf(content.component) : kept.find((item) => item.id === id)! };
  });
  // A link to a card brings it out of the stack if needed, scrolls to it and flashes it
  const focusCard = (id: string) => {
    if (collapsed.includes(id)) modules.toggleCollapsed(id);
    requestAnimationFrame(() => {
      const card = document.getElementById(`card-${id}`);
      if (!card) return;
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      card.classList.remove('flash');
      void card.offsetWidth;
      card.classList.add('flash');
    });
  };
  const tools = (sources: Record<string, ChartSource>): Tools => ({
    sources, onOpenSource: openSource, today, checks, cleared, focusCard,
    cards: cards.flatMap(({ id, content }) => (content ? [{ module: id, title: content.component.title, refs: content.component.items.flatMap((item) => item.sources) }] : [])),
  });
  const updatedText = view && `Updated ${new Date(view.generatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;

  return <main className="sidebar-app">
    {view && <PatientHeader name={view.patient.name} mrn={view.patient.mrn} stage={view.stage} />}
    <div className={loading ? 'loading-bar active' : 'loading-bar'} />
    {frozen?.reason === 'source' && <div className="frozen-banner" role="status">
      <span>Paused on <b>{tabLabel(frozen.context)}</b> while you check the source</span>
      <button onClick={() => setFrozen(null)}>Update for this tab</button>
    </div>}
    {frozen?.reason === 'manual' && <div className="frozen-banner manual" role="status">
      <span><Snowflake size={12} /> Frozen on <b>{tabLabel(frozen.context)}</b>{!isAt(context, frozen.context) && <> · you're on {tabLabel(context)}</>}</span>
      <span className="frozen-actions">
        {!isAt(context, frozen.context) && <button onClick={() => setFrozen({ reason: 'manual', context })}>Update now</button>}
        <button onClick={toggleFreeze}>Unfreeze</button>
      </span>
    </div>}
    <div className="sidebar-scroll">
      {!patientId ? <EmptyState icon="?" title="No patient selected" detail="Open the sidebar from a patient chart." />
        : error && !view ? <EmptyState icon="!" title="Unable to load the sidebar" detail={error} />
        // While the next tab loads, the previous tab's cards stay visible but faded so they don't read as
        // current, until the new tab's first module arrives
        : view || streaming ? <>
          {error && <p className="module-status error">Couldn't update: {error}</p>}
          <div className={loading && !streaming ? 'module-list stale-view' : 'module-list'} aria-busy={loading}>
            {cards.filter((card) => !collapsed.includes(card.id)).map(({ id, content, intent }) => <ModuleCard key={id} id={id} title={intent.title} about={intent.about}
              component={content?.component ?? null} tools={tools(content?.sources ?? {})}
              pinned={pinned.some((item) => item.id === id)} locked={locked.some((item) => item.id === id)}
              status={content ? undefined : loading ? 'Regenerating…' : "Couldn't regenerate this module for the current chart."}
              onPin={() => modules.togglePin(page, intent)} onLock={() => modules.toggleLock(intent)} onStack={() => modules.toggleCollapsed(id)} onRemove={() => remove(id, intent.title)} />)}
            {streaming && <div className="module-writing" role="status">Writing the next module…</div>}
          </div>
          {cards.some((card) => collapsed.includes(card.id)) && <div className="wallet" aria-label="Stacked modules">
            {cards.filter((card) => collapsed.includes(card.id)).map(({ id, content, intent }) => <StackedCard key={id} title={intent.title} category={content?.component.category ?? 'discharge'}
              updated={content?.component.updatedAt && `Updated ${stamp(content.component.updatedAt, today)}`} onOpen={() => modules.toggleCollapsed(id)} />)}
          </div>}
          <AskModule context={viewContext} seenThrough={seenThrough} onModule={(component, sources) => {
            setAsked((current) => ({ ...current, [component.module]: { component, sources } }));
            modules.keep(page, intentOf(component));
          }} />
        </>
        : loading && <EmptyState icon="…" title="Reading the chart" />}
      {debugEnabled && <DebugPanel steps={debug} />}
    </div>
    {undo && <div className="undo-bar" role="status">
      <span>Removed <b>{undo.title}</b></span>
      <button onClick={() => { modules.restore(undo.layout); setUndo(null); }}>Undo</button>
    </div>}
    {patientId && <footer className="sidebar-footer">
      <span>Generated by <b>AiDA</b></span>
      <span className="toolbar-status" role="status">{loading ? `Loading ${tabLabel(viewContext)}…` : updatedText}</span>
      <button className={frozen?.reason === 'manual' ? 'icon-button on' : 'icon-button'} onClick={toggleFreeze} aria-pressed={frozen?.reason === 'manual'} title={frozen?.reason === 'manual' ? 'Unfreeze: follow the EHR again' : 'Freeze: stop updating until you ask'}>
        <Snowflake size={14} />
      </button>
      <button className="icon-button" onClick={refresh} disabled={loading} title="Ask the AI again for this tab, ignoring saved answers">
        <RefreshCw size={14} className={loading ? 'spinning' : undefined} />
      </button>
    </footer>}
  </main>;
}

// The patient's name and MRN, and where they are on the way to discharge as four dots
function PatientHeader({ name, mrn, stage }: { name: string; mrn: string; stage: StageAssessment }) {
  const step = dischargeStageSchema.options.indexOf(stage.stage);
  return <header className="patient-header">
    <div>
      <h1>{name}</h1>
      <span>MRN {mrn}</span>
    </div>
    <div className="patient-stage" title={`${stage.rationale} (${Math.round(stage.confidence * 100)}% confidence)`}>
      <b>{dischargeStageLabels[stage.stage]}</b>
      <span className="stage-dots" aria-label={`Stage ${step + 1} of ${dischargeStageSchema.options.length}`}>
        {dischargeStageSchema.options.map((option, index) => <i key={option} className={index <= step ? 'on' : undefined} />)}
      </span>
    </div>
  </header>;
}

// Asks the model for one more module in the nurse's own words. It's pinned to this page, so later
// views regenerate it from the current chart.
function AskModule({ context, seenThrough, onModule }: { context: NurseContext; seenThrough: string | null; onModule: (component: UiComponent, sources: Record<string, ChartSource>) => void }) {
  const [request, setRequest] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!patientId || !request.trim() || busy) return;
    setBusy(true);
    setProblem('');
    const step = `ask-${Date.now()}`;
    logDebug('start', `Asking for a module: ${request}`, step);
    try {
      const response = await fetch(`${sidebarApi}/patients/${encodeURIComponent(patientId)}/modules`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ context, request: request.trim(), seenThrough }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(sidebarErrorSchema.safeParse(body).data?.error ?? `${response.status} ${response.statusText}`);
      const parsed = moduleResponseSchema.parse(body);
      if (!parsed.component) throw new Error('The AI found nothing in the chart for that. Asking needs an AI model; the offline stub can\'t write modules.');
      onModule(parsed.component, parsed.sources);
      setRequest('');
      logDebug('done', `Module "${parsed.component.title}" added`, step);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : String(reason);
      setProblem(message);
      logDebug('error', `Ask failed: ${message}`, step);
    } finally {
      setBusy(false);
    }
  };
  return <form className="ask-module" onSubmit={submit}>
    <Sparkles size={13} className="ask-icon" aria-hidden />
    <input value={request} onChange={(event) => setRequest(event.target.value)} placeholder="Ask for a module, e.g. who is taking her home?" aria-label="Ask for a module" disabled={busy} maxLength={300} />
    <button type="submit" disabled={busy || !request.trim()}>{busy ? 'Adding…' : 'Add'}</button>
    {problem && <p className="module-status error">{problem}</p>}
  </form>;
}
