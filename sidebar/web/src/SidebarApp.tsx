import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { NurseContext, OpenSourceMessage } from '@app/contracts';
import { EmptyState, SubTabs } from '@app/ui';
import { DebugPanel } from './DebugPanel';
import { logDebug, useDebugStream } from './debugLog';
import { GeneratedView } from './GeneratedView';
import { ehrOrigin, useNurseContext } from './useNurseContext';
import { useSidebarView } from './useSidebarView';

const tabs = ['Summary'];
const patientId = new URLSearchParams(location.search).get('patientId');
logDebug('info', `Sidebar opened for ${patientId ?? 'no patient'}`);

const tabLabel = (context: NurseContext) => [context.activity, context.subtab].filter(Boolean).join(' / ');
// A source with no sub-tab matches whichever sub-tab the EHR opens by default
const isAt = (context: NurseContext, target: NurseContext) => context.activity === target.activity && (target.subtab === null || context.subtab === target.subtab);

export function SidebarApp() {
  const [tab, setTab] = useState(tabs[0]);
  const context = useNurseContext();
  // After a source link opens an EHR tab, the view stays on the tab it was made for instead of
  // regenerating there. It unfreezes when the nurse goes anywhere but that source, or asks to update.
  const [frozen, setFrozen] = useState<{ context: NurseContext; target: NurseContext } | null>(null);
  useEffect(() => {
    setFrozen((current) => (current && !isAt(context, current.target) ? null : current));
  }, [context]);
  const viewContext = frozen?.context ?? context;
  const { view, loading, error, debug, refresh } = useSidebarView(patientId, viewContext);
  const debugEnabled = useDebugStream(patientId);
  const openSource = (location: NurseContext) => {
    const message: OpenSourceMessage = { type: 'aida:open-source', location };
    window.parent.postMessage(message, ehrOrigin);
    if (isAt(context, location)) return;
    setFrozen((current) => ({ context: current?.context ?? context, target: location }));
    logDebug('info', `Opened source ${tabLabel(location)}; sidebar paused on ${tabLabel(frozen?.context ?? context)}`);
  };
  return <main className="sidebar-app">
    <SubTabs label="Sidebar tabs" tabs={tabs} selected={tab} onChange={setTab} />
    {patientId && <div className="sidebar-toolbar">
      <span role="status">{loading ? `Loading ${tabLabel(viewContext)}…` : view && `Updated ${new Date(view.generatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`}</span>
      <button onClick={refresh} disabled={loading} title="Ask the AI again for this tab, ignoring saved answers">
        <RefreshCw size={13} className={loading ? 'spinning' : undefined} /> Refresh
      </button>
    </div>}
    <div className={loading ? 'loading-bar active' : 'loading-bar'} />
    {frozen && <div className="frozen-banner" role="status">
      <span>Paused on <b>{tabLabel(frozen.context)}</b> while you check the source</span>
      <button onClick={() => setFrozen(null)}>Update for this tab</button>
    </div>}
    {!patientId ? <EmptyState icon="?" title="No patient selected" detail="Open the sidebar from a patient chart." />
      : error ? <EmptyState icon="!" title="Unable to load the sidebar" detail={error} />
      // While the next tab loads, the previous tab's cards stay visible but faded so they don't read as current
      : view ? <div className={loading ? 'stale-view' : undefined} aria-busy={loading}><GeneratedView view={view} onOpenSource={openSource} /></div>
      : loading && <EmptyState icon="…" title="Reading the chart" />}
    {debugEnabled && <DebugPanel steps={debug} />}
  </main>;
}
