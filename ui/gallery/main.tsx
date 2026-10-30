import { Circle, Plus, RefreshCw } from 'lucide-react';
import { StrictMode, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/styles.css';
import './gallery.css';
import { Badge, EmptyState, InfoField, Metric, MetricRow, Page, PageToolbar, Panel, PickerDialog, SubTabs, SummaryBar, Tab, TabbedPanel, tabColors, Toast } from '../src';

// Every shared component on one page, for designing and reviewing them in isolation.
function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="gallery-section"><h2>{title}</h2><div className="gallery-demo">{children}</div></section>;
}

function Gallery() {
  const [subtab, setSubtab] = useState('Labs');
  const [selectedTab, setSelectedTab] = useState('teal');
  const [showPicker, setShowPicker] = useState(false);
  return <main className="gallery">
    <h1>@app/ui</h1>
    <Section title="Tab (folder)">
      <div className="gallery-row">{tabColors.map((color) => <Tab key={color} label={color} icon={<Circle size={11} />} color={color} selected={selectedTab === color} onClick={() => setSelectedTab(color)} />)}</div>
    </Section>
    <Section title="Tab (plain)">
      <div className="gallery-row">{['Summary', 'Chart Review', 'Notes'].map((label, index) => <Tab key={label} label={label} icon={<Circle size={11} />} variant="plain" selected={index === 0} />)}</div>
    </Section>
    <Section title="Panel, MetricRow, Metric">
      <Panel title="Overview"><MetricRow><Metric label="Current encounter" value="4W-412" /><Metric label="Last result" value="92 bpm" /></MetricRow><h3>Recent events</h3></Panel>
    </Section>
    <Section title="TabbedPanel, SubTabs, SummaryBar">
      <TabbedPanel><SubTabs label="Results views" tabs={['All Results', 'Labs', 'Imaging']} selected={subtab} onChange={setSubtab} /><SummaryBar label={subtab}>3 records</SummaryBar><table><thead><tr><th>RECORD</th><th>STATUS</th></tr></thead><tbody><tr><td><strong>Sodium</strong><small>Laboratory result</small></td><td>Final</td></tr></tbody></table></TabbedPanel>
    </Section>
    <Section title="InfoField">
      <Panel title="Demographics"><InfoField label="MRN" value="MRN-104829" /><InfoField label="Code status" value="Full code" /></Panel>
    </Section>
    <Section title="Page">
      <Page title="Chart Review" onClose={() => undefined}><Panel title="Content">Toolbar and content share one background.</Panel></Page>
    </Section>
    <Section title="PageToolbar">
      <PageToolbar title="Chart Review" onClose={() => undefined}><button><RefreshCw size={14} /> Refresh</button><button className="primary">Primary</button></PageToolbar>
    </Section>
    <Section title="Buttons and Badge">
      <div className="gallery-row"><button>Default</button><button className="primary">Primary</button><button>In Basket <Badge>3</Badge></button></div>
    </Section>
    <Section title="EmptyState">
      <EmptyState icon={<Plus size={28} />} title="Empty compare pane" detail="Use the plus button to add a tab." />
    </Section>
    <Section title="PickerDialog and Toast">
      <button onClick={() => setShowPicker(true)}>Open picker</button>
      {showPicker && <PickerDialog id="demo" title="Add window" description="Choose a window." items={['Summary', 'Notes', 'MAR']} selectedItems={['Summary']} onSelect={() => setShowPicker(false)} onClose={() => setShowPicker(false)} />}
      <div className="gallery-toast"><Toast message="Signed in to selected patients" /></div>
    </Section>
  </main>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><Gallery /></StrictMode>);
