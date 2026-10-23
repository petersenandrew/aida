import type { DragEvent, MouseEvent, ReactNode } from 'react';
import type { Activity, ActivityTabLocation } from './activityTabs';
import { activitySubTabs, getActivityTab } from './activityTabs';

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="panel"><div className="panel-heading"><h2>{title}</h2><button aria-label={`Collapse ${title}`}>⌄</button></div>{children}</section>;
}

export function TabbedPanel({ children }: { children: ReactNode }) {
  return <section className="panel tabbed-panel">{children}</section>;
}

export function SubtabSummary({ tab, patientName, count, detail }: { tab: string; patientName: string; count: number; detail: string }) {
  return <div className="subtab-context"><strong>{tab}</strong><span>{detail} · {count} patient-specific record{count === 1 ? '' : 's'} for {patientName}</span></div>;
}

export function ActivityTabButton({ activity, location, selected, onSelect, onDragStart, onDragEnd, onDrop, onContextMenu }: {
  activity: Activity;
  location: ActivityTabLocation;
  selected: boolean;
  onSelect: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDrop: (event: DragEvent<HTMLButtonElement>) => void;
  onContextMenu?: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  const tab = getActivityTab(activity);
  return <button className={`activity-tab activity-tab-${tab.color} ${selected ? 'selected-activity' : ''}`} draggable onDragStart={(event) => {
    event.dataTransfer.setData('text/ehr-tab', JSON.stringify({ tab: activity, source: location }));
    onDragStart();
  }} onDragEnd={onDragEnd} onDragOver={(event) => event.preventDefault()} onDrop={onDrop} onClick={onSelect} onContextMenu={onContextMenu} aria-label={`${activity} activity tab`} aria-selected={selected}>
    <span className="activity-tab-icon">{tab.icon}</span><span>{activity}</span>
  </button>;
}

export function ActivityPageHeader({ title, onClose }: { title: string; onClose: () => void }) {
  return <div className="chart-toolbar"><strong>{title}</strong><button>↻ Refresh</button><button>Review Selected</button><button>Preview</button><button>More ▾</button><button className="page-close" onClick={onClose} aria-label={`Close ${title} window`}>×</button></div>;
}

export function WindowPicker({ location, activities, allActivities, onAdd, onClose }: {
  location: ActivityTabLocation;
  activities: Activity[];
  allActivities: Activity[];
  onAdd: (activity: Activity) => void;
  onClose: () => void;
}) {
  return <div className="window-picker-backdrop" role="presentation" onClick={onClose}>
    <section className="window-picker" role="dialog" aria-modal="true" aria-labelledby={`${location}-window-picker-title`} onClick={(event) => event.stopPropagation()}>
      <header className="window-picker-header"><div><h2 id={`${location}-window-picker-title`}>Add window</h2><p>Choose a window to add to the {location} tab bar.</p></div><button onClick={onClose} aria-label="Close add window dialog">×</button></header>
      <div className="window-picker-list">{allActivities.map((activity) => <button key={activity} className={activities.includes(activity) ? 'window-picker-item open' : 'window-picker-item'} onClick={() => onAdd(activity)}><span className="window-picker-check">{activities.includes(activity) ? '✓' : '＋'}</span><span>{activity}</span><small>{activities.includes(activity) ? 'Already open' : 'Add window'}</small></button>)}</div>
    </section>
  </div>;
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
