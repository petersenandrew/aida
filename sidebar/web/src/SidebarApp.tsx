import { useState } from 'react';
import { EmptyState, SubTabs } from '@app/ui';
import { GeneratedView } from './GeneratedView';
import { useNurseContext } from './useNurseContext';
import { useSidebarView } from './useSidebarView';

const tabs = ['Summary'];
const patientId = new URLSearchParams(location.search).get('patientId');

export function SidebarApp() {
  const [tab, setTab] = useState(tabs[0]);
  const context = useNurseContext();
  const { view, loading, error } = useSidebarView(patientId, context);
  return <main className="sidebar-app">
    <SubTabs label="Sidebar tabs" tabs={tabs} selected={tab} onChange={setTab} />
    {!patientId ? <EmptyState icon="?" title="No patient selected" detail="Open the sidebar from a patient chart." />
      : error ? <EmptyState icon="!" title="Unable to load the sidebar" detail={error} />
      : view ? <GeneratedView view={view} />
      : loading && <EmptyState icon="…" title="Reading the chart" />}
  </main>;
}
