import { ChevronLeft, ChevronRight, CircleHelp, Maximize, SquareArrowOutUpRight } from 'lucide-react';
import { useRef, type DragEvent, type MouseEvent, type ReactNode } from 'react';
import { Page, PickerDialog, SubTabs, SummaryBar, Tab } from '@app/ui';
import type { Activity, ActivityTabLocation } from './activityTabs';
import { activitySubTabs, getActivityTab } from './activityTabs';

// EHR-specific wiring (activity names, drag payloads) around the shared @app/ui components.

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
  return <Tab label={activity} icon={<tab.icon size={11} />} color={tab.color} variant={location === 'center' ? 'folder' : 'plain'} selected={selected} draggable onDragStart={(event) => {
    event.dataTransfer.setData('text/ehr-tab', JSON.stringify({ tab: activity, source: location }));
    onDragStart();
  }} onDragEnd={onDragEnd} onDragOver={(event) => event.preventDefault()} onDrop={onDrop} onClick={onSelect} onContextMenu={onContextMenu} aria-label={`${activity} activity tab`} />;
}

export function ActivityPage({ title, onClose, subtabs, children }: { title: string; onClose: () => void; subtabs?: ReactNode; children: ReactNode }) {
  return <Page title={title} onClose={onClose} subtabs={subtabs} toolbar={<><button className="page-toolbar-icon" aria-label="Help" title="Help"><CircleHelp size={16} /></button><button className="page-toolbar-icon" aria-label="Pop out" title="Pop out"><SquareArrowOutUpRight size={16} /></button><button className="page-toolbar-icon" aria-label="Full screen" title="Full screen"><Maximize size={16} /></button></>}>{children}</Page>;
}

// Tab row with arrow buttons that scroll it; the scrollbar itself is hidden.
export function TabStrip({ children, onDragOver, onDrop }: { children: ReactNode; onDragOver?: (event: DragEvent<HTMLDivElement>) => void; onDrop?: (event: DragEvent<HTMLDivElement>) => void }) {
  const strip = useRef<HTMLDivElement>(null);
  const scroll = (direction: number) => strip.current?.scrollBy({ left: direction * 160, behavior: 'smooth' });
  return <><button className="tab-arrow" onClick={() => scroll(-1)} aria-label="Scroll tabs left"><ChevronLeft size={20} /></button><button className="tab-arrow" onClick={() => scroll(1)} aria-label="Scroll tabs right"><ChevronRight size={20} /></button><div className="tab-scroll" ref={strip} onDragOver={onDragOver} onDrop={onDrop}>{children}</div></>;
}

export function ActivitySubTabs({ activity, selected, onChange }: { activity: Activity; selected: string; onChange: (tab: string) => void }) {
  return <SubTabs label={`${activity} views`} tabs={activitySubTabs[activity] ?? []} selected={selected} onChange={onChange} onTabDragStart={(event, tab) => event.dataTransfer.setData('text/ehr-subtab', JSON.stringify({ activity, tab }))} />;
}

export function SubtabSummary({ tab, patientName, count, detail }: { tab: string; patientName: string; count: number; detail: string }) {
  return <SummaryBar label={tab}>{detail} · {count} patient-specific record{count === 1 ? '' : 's'} for {patientName}</SummaryBar>;
}

export function WindowPicker({ location, activities, allActivities, onAdd, onClose }: {
  location: ActivityTabLocation;
  activities: Activity[];
  allActivities: Activity[];
  onAdd: (activity: Activity) => void;
  onClose: () => void;
}) {
  return <PickerDialog id={`${location}-window-picker`} title="Add window" description={`Choose a window to add to the ${location} tab bar.`} items={allActivities} selectedItems={activities} selectedHint="Already open" unselectedHint="Add window" onSelect={(item) => onAdd(item as Activity)} onClose={onClose} />;
}
