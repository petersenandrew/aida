import type { ReactNode } from 'react';
import type { Activity } from './activityTabs';
import { activitySubTabs } from './activityTabs';

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="panel"><div className="panel-heading"><h2>{title}</h2><button aria-label={`Collapse ${title}`}>⌄</button></div>{children}</section>;
}

export function TabbedPanel({ children }: { children: ReactNode }) {
  return <section className="panel tabbed-panel">{children}</section>;
}

export function SubtabSummary({ tab, patientName, count, detail }: { tab: string; patientName: string; count: number; detail: string }) {
  return <div className="subtab-context"><strong>{tab}</strong><span>{detail} · {count} patient-specific record{count === 1 ? '' : 's'} for {patientName}</span></div>;
}

export function Metric({ label, value }: { label: string; value: string }) {
  return <div className="metric"><span>{label}</span><strong>{value}</strong></div>;
}

export function Info({ label, value }: { label: string; value: string }) {
  return <div className="info-field"><label>{label}</label><strong>{value}</strong></div>;
}

export function SubTabs({ activity, selected, onChange }: { activity: Activity; selected: string; onChange: (tab: string) => void }) {
  const tabs = activitySubTabs[activity] ?? [];
  if (tabs.length === 0) return null;
  return <div className="subtabs" role="tablist" aria-label={`${activity} views`}>{tabs.map((tab) => <button key={tab} className={tab === selected ? 'selected-subtab' : ''} draggable onDragStart={(event) => event.dataTransfer.setData('text/ehr-subtab', JSON.stringify({ activity, tab }))} onClick={() => onChange(tab)} role="tab" aria-selected={tab === selected}>{tab}</button>)}</div>;
}
