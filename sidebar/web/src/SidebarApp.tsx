import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { EmptyState, SubTabs } from '@app/ui';
import { DebugPanel } from './DebugPanel';
import { logDebug, useDebugStream } from './debugLog';
import { GeneratedView } from './GeneratedView';
import { useNurseContext } from './useNurseContext';
import { useSidebarView } from './useSidebarView';

const tabs = ['Summary'];
const patientId = new URLSearchParams(location.search).get('patientId');
logDebug('info', `Sidebar opened for ${patientId ?? 'no patient'}`);

export function SidebarApp() {
  const [tab, setTab] = useState(tabs[0]);
  const context = useNurseContext();
  const { view, loading, error, debug, refresh } = useSidebarView(patientId, context);
  const debugEnabled = useDebugStream(patientId);
  const tabName = [context.activity, context.subtab].filter(Boolean).join(' / ');
  return <main className="sidebar-app">
    <SubTabs label="Sidebar tabs" tabs={tabs} selected={tab} onChange={setTab} />
    {patientId && <div className="sidebar-toolbar">
      <span role="status">{loading ? `Loading ${tabName}…` : view && `Updated ${new Date(view.generatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`}</span>
      <button onClick={refresh} disabled={loading} title="Ask the AI again for this tab, ignoring saved answers">
        <RefreshCw size={13} className={loading ? 'spinning' : undefined} /> Refresh
      </button>
    </div>}
    <div className={loading ? 'loading-bar active' : 'loading-bar'} />
    {!patientId ? <EmptyState icon="?" title="No patient selected" detail="Open the sidebar from a patient chart." />
      : error ? <EmptyState icon="!" title="Unable to load the sidebar" detail={error} />
      // While the next tab loads, the previous tab's cards stay visible but faded so they don't read as current
      : view ? <div className={loading ? 'stale-view' : undefined} aria-busy={loading}><GeneratedView view={view} /></div>
      : loading && <EmptyState icon="…" title="Reading the chart" />}
    {debugEnabled && <DebugPanel steps={debug} />}
  </main>;
}
