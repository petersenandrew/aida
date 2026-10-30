import type { DragEvent } from 'react';

export function SubTabs({ label, tabs, selected, onChange, onTabDragStart }: {
  label: string;
  tabs: string[];
  selected: string;
  onChange: (tab: string) => void;
  onTabDragStart?: (event: DragEvent<HTMLButtonElement>, tab: string) => void;
}) {
  if (tabs.length === 0) return null;
  return <div className="subtabs" role="tablist" aria-label={label}>{tabs.map((tab) => <button
    key={tab}
    className={tab === selected ? 'selected-subtab' : ''}
    draggable={Boolean(onTabDragStart)}
    onDragStart={onTabDragStart && ((event) => onTabDragStart(event, tab))}
    onClick={() => onChange(tab)}
    role="tab"
    aria-selected={tab === selected}
  >{tab}</button>)}</div>;
}
