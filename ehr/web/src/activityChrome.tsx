import { ArrowLeft, ArrowRight, CircleHelp, Maximize, SquareArrowOutUpRight, X } from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent, type MouseEvent, type ReactNode } from 'react';
import { Page, PickerDialog, SubTabs, Tab } from '@app/ui';
import type { Activity, ActivityTabLocation } from './activityTabs';
import { activitySubTabs, getActivityTab } from './activityTabs';
import { aidaLogoUrl } from './aida';

// EHR-specific wiring (activity names, drag payloads) around the shared @app/ui components.

export function ActivityTabButton({ activity, selected, onSelect, onDragStart, onContextMenu, onClose, updated = false }: {
  activity: Activity;
  selected: boolean;
  onSelect: () => void;
  onDragStart: () => void;
  onContextMenu?: (event: MouseEvent<HTMLButtonElement>) => void;
  // A close control on the tab itself (the aida tab)
  onClose?: () => void;
  // The aida tab's yellow state: the sidebar has updates the nurse hasn't seen
  updated?: boolean;
}) {
  const tab = getActivityTab(activity);
  const aida = activity === 'AiDA';
  // A span, not a button: the tab is a button already
  const close = onClose && <span className="tab-close" role="button" tabIndex={0} aria-label={`Close ${activity}`} onClick={(event) => { event.stopPropagation(); onClose(); }} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); onClose(); } }}><X size={12} /></span>;
  return <Tab label={activity} icon={aida ? <img className="tab-aida-logo" src={aidaLogoUrl} alt="" draggable={false} /> : <tab.icon size={11} />} trailing={close} className={aida ? `tab-aida${updated ? ' tab-aida-updated' : ''}` : undefined} color={tab.color} variant="folder" selected={selected} draggable onDragStart={(event) => {
    // Firefox only starts a drag that carries data
    event.dataTransfer.setData('text/ehr-tab', activity);
    event.dataTransfer.effectAllowed = 'move';
    onDragStart();
  }} onClick={onSelect} onContextMenu={onContextMenu} aria-label={`${activity} activity tab`} />;
}

export function ActivityPage({ title, onClose, subtabs, children }: { title: string; onClose: () => void; subtabs?: ReactNode; children: ReactNode }) {
  return <Page title={title} onClose={onClose} subtabs={subtabs} toolbar={<><button className="page-toolbar-icon" aria-label="Help" title="Help"><CircleHelp size={16} /></button><button className="page-toolbar-icon" aria-label="Pop out" title="Pop out"><SquareArrowOutUpRight size={16} /></button><button className="page-toolbar-icon" aria-label="Full screen" title="Full screen"><Maximize size={16} /></button></>}>{children}</Page>;
}

// Tab row with arrow buttons that scroll it; the scrollbar itself is hidden. While a tab is being
// dragged, a marker shows where it would be inserted and onDropAt gets that index.
export function TabStrip({ children, dragging = false, onDropAt, arrows = true }: { children: ReactNode; dragging?: boolean; onDropAt?: (index: number) => void; arrows?: boolean }) {
  const strip = useRef<HTMLDivElement>(null);
  const [marker, setMarker] = useState<{ index: number; left: number } | null>(null);
  useEffect(() => {
    if (!dragging) setMarker(null);
  }, [dragging]);
  const scroll = (direction: number) => strip.current?.scrollBy({ left: direction * 160, behavior: 'smooth' });
  // Which way the strip can still scroll, so the arrow pointing past either end reads as disabled
  const [canScroll, setCanScroll] = useState({ left: false, right: false });
  const updateCanScroll = () => {
    const el = strip.current;
    if (el) setCanScroll({ left: el.scrollLeft > 0, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 1 });
  };
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const observer = new ResizeObserver(updateCanScroll);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(updateCanScroll, [children]);
  // The selected tab stays in view, e.g. one just dropped at the end of a long row. Screenshot build:
  // off, so the row always starts at its first tab
  const followSelected = false;
  useEffect(() => {
    if (!followSelected) return;
    // After layout, so a tab just added is measured at its full width
    const frame = requestAnimationFrame(() => {
      const el = strip.current;
      const selected = el?.querySelector<HTMLElement>(':scope > .tab-selected');
      if (!el || !selected) return;
      const box = el.getBoundingClientRect();
      const tab = selected.getBoundingClientRect();
      const margin = 16;
      if (tab.left < box.left) el.scrollBy({ left: tab.left - box.left - margin, behavior: 'smooth' });
      else if (tab.right > box.right) el.scrollBy({ left: tab.right - box.right + margin, behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [children]);
  // Before the first tab whose middle is right of the pointer, or after the last one
  const insertPoint = (clientX: number) => {
    const tabs = [...(strip.current?.querySelectorAll<HTMLElement>(':scope > .tab') ?? [])];
    const found = tabs.findIndex((tab) => {
      const rect = tab.getBoundingClientRect();
      return clientX < rect.left + rect.width / 2;
    });
    const index = found < 0 ? tabs.length : found;
    const last = tabs[tabs.length - 1];
    const left = tabs[index] ? tabs[index].offsetLeft : last ? last.offsetLeft + last.offsetWidth : 0;
    return { index, left };
  };
  const dropHandlers = dragging && onDropAt ? {
    onDragOver: (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      setMarker(insertPoint(event.clientX));
    },
    onDragLeave: (event: DragEvent<HTMLDivElement>) => {
      if (!strip.current?.contains(event.relatedTarget as Node | null)) setMarker(null);
    },
    onDrop: (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      setMarker(null);
      onDropAt(insertPoint(event.clientX).index);
    },
  } : {};
  return <>{arrows && <span className="tab-arrows"><button className="tab-arrow" onClick={() => scroll(-1)} disabled={!canScroll.left} aria-label="Scroll tabs left"><ArrowLeft size={15} /></button><button className="tab-arrow" onClick={() => scroll(1)} disabled={!canScroll.right} aria-label="Scroll tabs right"><ArrowRight size={15} /></button></span>}<div className="tab-scroll" ref={strip} onScroll={updateCanScroll} {...dropHandlers}>{children}{marker && <span className="tab-insert-marker" style={{ left: marker.left }} />}</div></>;
}

export function ActivitySubTabs({ activity, selected, onChange, onDragStart }: { activity: Activity; selected: string; onChange: (tab: string) => void; onDragStart?: (tab: string) => void }) {
  return <SubTabs label={`${activity} views`} tabs={activitySubTabs[activity] ?? []} selected={selected} onChange={onChange} onTabDragStart={(event, tab) => {
    event.dataTransfer.setData('text/ehr-subtab', JSON.stringify({ activity, tab }));
    onDragStart?.(tab);
  }} />;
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
