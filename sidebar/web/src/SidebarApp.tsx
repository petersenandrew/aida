import { useState } from 'react';
import { SubTabs } from '@app/ui';

const tabs = ['Summary'];

export function SidebarApp() {
  const [tab, setTab] = useState(tabs[0]);
  return <main className="sidebar-app">
    <SubTabs label="Sidebar tabs" tabs={tabs} selected={tab} onChange={setTab} />
  </main>;
}
