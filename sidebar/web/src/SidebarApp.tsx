import { useEffect, useRef, useState, type FormEvent } from 'react';
import { RefreshCw, Snowflake, Sparkles } from 'lucide-react';
import type { NurseContext, OpenSourceMessage } from '@app/contracts';
import { dischargeStageLabels, moduleResponseSchema, sidebarErrorSchema, type ChartSource, type ModuleIntent } from '@app/contracts/sidebar';
import type { UiComponent } from '@app/sidebar-catalog';
import { EmptyState, SubTabs } from '@app/ui';
import { DebugPanel } from './DebugPanel';
import { logDebug, useDebugStream } from './debugLog';
import { ModuleBody, type OpenSource } from './GeneratedView';
import { ModuleCard } from './ModuleCard';
import { pageKeyOf, useModuleLayout, type ModuleLayout } from './useModuleLayout';
import { ehrOrigin, useNurseContext } from './useNurseContext';
import { useSidebarView } from './useSidebarView';

const tabs = ['Summary'];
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
  const [tab, setTab] = useState(tabs[0]);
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

  return <main className="sidebar-app">
    <SubTabs label="Sidebar tabs" tabs={tabs} selected={tab} onChange={setTab} />
    {patientId && <div className="sidebar-toolbar">
      {view && <span className={`stage-chip stage-${view.stage.stage}`} title={`${view.stage.rationale} (${Math.round(view.stage.confidence * 100)}% confidence)`}>{dischargeStageLabels[view.stage.stage]}</span>}
      <span className="toolbar-status" role="status">{loading ? `Loading ${tabLabel(viewContext)}…` : view && `Updated ${new Date(view.generatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`}</span>
      <button className={frozen?.reason === 'manual' ? 'toolbar-button on' : 'toolbar-button'} onClick={toggleFreeze} aria-pressed={frozen?.reason === 'manual'} title={frozen?.reason === 'manual' ? 'Unfreeze: follow the EHR again' : 'Freeze: stop updating until you ask'}>
        <Snowflake size={13} /> {frozen?.reason === 'manual' ? 'Frozen' : 'Freeze'}
      </button>
      <button className="toolbar-button" onClick={refresh} disabled={loading} title="Ask the AI again for this tab, ignoring saved answers">
        <RefreshCw size={13} className={loading ? 'spinning' : undefined} /> Refresh
      </button>
    </div>}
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
    {!patientId ? <EmptyState icon="?" title="No patient selected" detail="Open the sidebar from a patient chart." />
      : error && !view ? <EmptyState icon="!" title="Unable to load the sidebar" detail={error} />
      // While the next tab loads, the previous tab's cards stay visible but faded so they don't read as
      // current, until the new tab's first module arrives
      : view || streaming ? <>
        {error && <p className="module-status error">Couldn't update: {error}</p>}
        <div className={loading && !streaming ? 'module-grid stale-view' : 'module-grid'} aria-busy={loading}>
          {order.map((id) => {
            const content = contentOf(id);
            const intent = content ? intentOf(content.component) : kept.find((item) => item.id === id)!;
            const isLocked = locked.some((item) => item.id === id);
            return <ModuleCard key={id} title={intent.title} about={intent.about} component={content?.component ?? null}
              pinned={pinned.some((item) => item.id === id)} locked={isLocked} collapsed={collapsed.includes(id)}
              status={content ? undefined : loading ? 'Regenerating…' : "Couldn't regenerate this module for the current chart."}
              onPin={() => modules.togglePin(page, intent)} onLock={() => modules.toggleLock(intent)} onCollapse={() => modules.toggleCollapsed(id)} onRemove={() => remove(id, intent.title)}>
              {content && <ModuleBody component={content.component} sources={content.sources} onOpenSource={openSource} />}
            </ModuleCard>;
          })}
          {streaming && <div className="module-writing" role="status">Writing the next module…</div>}
        </div>
        <AskModule context={viewContext} seenThrough={seenThrough} onModule={(component, sources) => {
          setAsked((current) => ({ ...current, [component.module]: { component, sources } }));
          modules.keep(page, intentOf(component));
        }} />
      </>
      : loading && <EmptyState icon="…" title="Reading the chart" />}
    {undo && <div className="undo-bar" role="status">
      <span>Removed <b>{undo.title}</b></span>
      <button onClick={() => { modules.restore(undo.layout); setUndo(null); }}>Undo</button>
    </div>}
    {debugEnabled && <DebugPanel steps={debug} />}
  </main>;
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
      const response = await fetch(`/api/sidebar/patients/${encodeURIComponent(patientId)}/modules`, {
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
