import { useEffect, useRef, useState } from 'react';
import { Plus, RefreshCw, Snowflake } from 'lucide-react';
import type { NurseContext, OpenSourceMessage } from '@app/contracts';
import { dischargeStageLabels } from '@app/contracts/sidebar';
import { EmptyState, PickerDialog, SubTabs } from '@app/ui';
import { DebugPanel } from './DebugPanel';
import { logDebug, useDebugStream } from './debugLog';
import { ModuleBody, type OpenSource } from './GeneratedView';
import { ModuleCard } from './ModuleCard';
import { pageKeyOf, useModuleLayout, type ModuleLayout } from './useModuleLayout';
import { useModuleContent } from './useModuleContent';
import { ehrOrigin, useNurseContext } from './useNurseContext';
import { useSidebarView } from './useSidebarView';

const tabs = ['Summary'];
const patientId = new URLSearchParams(location.search).get('patientId');
logDebug('info', `Sidebar opened for ${patientId ?? 'no patient'}`);

const tabLabel = (context: NurseContext) => [context.activity, context.subtab].filter(Boolean).join(' / ');
// A source with no sub-tab matches whichever sub-tab the EHR opens by default
const isAt = (context: NurseContext, target: NurseContext) => context.activity === target.activity && (target.subtab === null || context.subtab === target.subtab);
const unique = (ids: string[]) => [...new Set(ids)];

// The sidebar stops following the EHR while frozen. "manual" is the freeze button and holds until
// the nurse unfreezes; "source" is a source link, and lets go when the nurse goes anywhere but that source.
type Frozen = { reason: 'manual'; context: NurseContext } | { reason: 'source'; context: NurseContext; target: NurseContext };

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
  const { pinned, added, hidden } = modules.forPage(page);
  const { locked, collapsed } = modules.layout;
  const { view, loading, error, debug, refresh, refreshToken } = useSidebarView(patientId, viewContext, hidden);
  const wanted = unique([...locked, ...pinned, ...added]);
  const { content, loading: loadingModules } = useModuleContent(patientId, view, wanted, viewContext, frozen?.reason === 'manual', refreshToken);
  const debugEnabled = useDebugStream(patientId);
  const [picking, setPicking] = useState(false);
  const [undo, setUndo] = useState<{ title: string; layout: ModuleLayout } | null>(null);
  const undoTimer = useRef<number | undefined>(undefined);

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

  // Locked first, then this page's pinned and added modules, then the view's own picks
  const viewIds = view?.components.map((component) => component.module) ?? [];
  const order = unique([...locked, ...pinned, ...added, ...viewIds]).filter((id) => locked.includes(id) || !hidden.includes(id));
  const info = new Map(view?.availableModules.map((item) => [item.id, item]));
  const remove = (id: string, title: string) => {
    setUndo({ title, layout: modules.layout });
    modules.remove(page, id);
    window.clearTimeout(undoTimer.current);
    undoTimer.current = window.setTimeout(() => setUndo(null), 6000);
  };
  const shownTitles = order.map((id) => info.get(id)?.title).filter((title): title is string => Boolean(title));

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
      // While the next tab loads, the previous tab's cards stay visible but faded so they don't read as current
      : view ? <div className={loading ? 'module-list stale-view' : 'module-list'} aria-busy={loading}>
        {error && <p className="module-status error">Couldn't update: {error}</p>}
        {order.map((id) => {
          const fromView = view.components.find((component) => component.module === id);
          const stored = content[id];
          const component = fromView ?? stored?.component ?? null;
          // A pinned module with nothing to show for this patient is left out rather than shown empty
          if (!component && stored && !stored.error && !loadingModules.includes(id)) return null;
          const title = component?.title ?? info.get(id)?.title ?? id;
          const home = info.get(id);
          return <ModuleCard key={id} title={title} component={component}
            origin={home && !home.primary ? home.home : null}
            pinned={pinned.includes(id)} locked={locked.includes(id)} collapsed={collapsed.includes(id)}
            status={component ? undefined : stored?.error ? `Couldn't load: ${stored.error}` : 'Loading…'}
            onPin={() => modules.togglePin(page, id)} onLock={() => modules.toggleLock(id)} onCollapse={() => modules.toggleCollapsed(id)} onRemove={() => remove(id, title)}>
            {component && <ModuleBody component={component} sources={fromView ? view.sources : stored?.sources ?? {}} onOpenSource={openSource} />}
          </ModuleCard>;
        })}
        <button className="add-module" onClick={() => setPicking(true)}><Plus size={13} /> Add module</button>
      </div>
      : loading && <EmptyState icon="…" title="Reading the chart" />}
    {undo && <div className="undo-bar" role="status">
      <span>Removed <b>{undo.title}</b></span>
      <button onClick={() => { modules.restore(undo.layout); setUndo(null); }}>Undo</button>
    </div>}
    {picking && view && <PickerDialog id="add-module" title="Add module" description={`Modules about ${tabLabel(viewContext)} come first.`}
      items={view.availableModules.map((item) => item.title)} selectedItems={shownTitles} selectedHint="Showing" unselectedHint="Add"
      onSelect={(title) => {
        const item = view.availableModules.find((candidate) => candidate.title === title);
        if (item && !order.includes(item.id)) modules.add(page, item.id);
        setPicking(false);
      }} onClose={() => setPicking(false)} />}
    {debugEnabled && <DebugPanel steps={debug} />}
  </main>;
}
