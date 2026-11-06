import { useEffect, useState } from 'react';
import type { NurseContext } from '@app/contracts';

// How the nurse has arranged the sidebar's modules for one patient. Locked modules sit on top of
// every page; pinned, added and removed ones belong to one page (activity and sub-tab).
export type ModuleLayout = {
  locked: string[];
  collapsed: string[];
  pinned: Record<string, string[]>;
  added: Record<string, string[]>;
  hidden: Record<string, string[]>;
};

const emptyLayout: ModuleLayout = { locked: [], collapsed: [], pinned: {}, added: {}, hidden: {} };
const storageKey = (patientId: string) => `aida-sidebar-layout:${patientId}`;

export const pageKeyOf = (context: NurseContext) => `${context.activity}/${context.subtab ?? ''}`;

const toggle = (list: string[] = [], id: string) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
const without = (list: string[] = [], id: string) => list.filter((item) => item !== id);

// Kept in this browser only, as a convenience; it starts empty wherever storage is unavailable
function load(patientId: string | null): ModuleLayout {
  if (!patientId) return emptyLayout;
  try {
    const raw = localStorage.getItem(storageKey(patientId));
    return raw ? { ...emptyLayout, ...JSON.parse(raw) as Partial<ModuleLayout> } : emptyLayout;
  } catch {
    return emptyLayout;
  }
}

export function useModuleLayout(patientId: string | null) {
  const [layout, setLayout] = useState(() => load(patientId));
  useEffect(() => {
    if (!patientId) return;
    try {
      localStorage.setItem(storageKey(patientId), JSON.stringify(layout));
    } catch {
      // Storage is blocked; the layout lasts until the sidebar reloads
    }
  }, [patientId, layout]);

  return {
    layout,
    forPage: (page: string) => ({ pinned: layout.pinned[page] ?? [], added: layout.added[page] ?? [], hidden: layout.hidden[page] ?? [] }),
    togglePin: (page: string, id: string) => setLayout((current) => ({ ...current, pinned: { ...current.pinned, [page]: toggle(current.pinned[page], id) } })),
    toggleLock: (id: string) => setLayout((current) => ({ ...current, locked: toggle(current.locked, id) })),
    toggleCollapsed: (id: string) => setLayout((current) => ({ ...current, collapsed: toggle(current.collapsed, id) })),
    // Removing a module also unlocks it, so it doesn't come back on the next page
    remove: (page: string, id: string) => setLayout((current) => ({
      ...current,
      locked: without(current.locked, id),
      pinned: { ...current.pinned, [page]: without(current.pinned[page], id) },
      added: { ...current.added, [page]: without(current.added[page], id) },
      hidden: { ...current.hidden, [page]: [...without(current.hidden[page], id), id] },
    })),
    add: (page: string, id: string) => setLayout((current) => ({
      ...current,
      hidden: { ...current.hidden, [page]: without(current.hidden[page], id) },
      added: { ...current.added, [page]: [...without(current.added[page], id), id] },
    })),
    restore: setLayout,
  };
}
