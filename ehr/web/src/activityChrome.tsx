import type { DragEvent, MouseEvent } from 'react';
import { PageToolbar, PickerDialog, SubTabs, SummaryBar, Tab } from '@app/ui';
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
  return <Tab label={activity} icon={tab.icon} color={tab.color} variant={location === 'center' ? 'folder' : 'plain'} selected={selected} draggable onDragStart={(event) => {
    event.dataTransfer.setData('text/ehr-tab', JSON.stringify({ tab: activity, source: location }));
    onDragStart();
  }} onDragEnd={onDragEnd} onDragOver={(event) => event.preventDefault()} onDrop={onDrop} onClick={onSelect} onContextMenu={onContextMenu} aria-label={`${activity} activity tab`} />;
}

export function ActivityPageHeader({ title, onClose }: { title: string; onClose: () => void }) {
  return <PageToolbar title={title} onClose={onClose}><button>↻ Refresh</button><button>Review Selected</button><button>Preview</button><button>More ▾</button></PageToolbar>;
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
