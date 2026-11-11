import { useEffect, useState } from 'react';
import type { NurseContext } from '@app/contracts';
import type { ModuleIntent } from '@app/contracts/sidebar';

// How the nurse has arranged the sidebar's modules for one patient. Modules are generated, so the
// layout keeps each kept module's intent (id, title and what it's about), and every new view asks
// the model to regenerate it from the current chart. Locked modules sit on top of every page;
// pinned and removed ones belong to one page (activity and sub-tab).
export type ModuleLayout = {
  locked: ModuleIntent[];
  pinned: Record<string, ModuleIntent[]>;
  hidden: Record<string, string[]>;
  collapsed: string[];
};

const emptyLayout: ModuleLayout = { locked: [], pinned: {}, hidden: {}, collapsed: [] };
// v3: layouts from before the card redesign hold ids and component shapes that no longer exist
const storageKey = (patientId: string) => `aida-sidebar-layout-v3:${patientId}`;

export const pageKeyOf = (context: NurseContext) => `${context.activity}/${context.subtab ?? ''}`;

const has = (list: ModuleIntent[] = [], id: string) => list.some((item) => item.id === id);
const without = (list: ModuleIntent[] = [], id: string) => list.filter((item) => item.id !== id);
const toggle = (list: ModuleIntent[] = [], intent: ModuleIntent) => (has(list, intent.id) ? without(list, intent.id) : [...list, intent]);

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
    forPage: (page: string) => ({ pinned: layout.pinned[page] ?? [], hidden: layout.hidden[page] ?? [] }),
    togglePin: (page: string, intent: ModuleIntent) => setLayout((current) => ({ ...current, pinned: { ...current.pinned, [page]: toggle(current.pinned[page], intent) } })),
    toggleLock: (intent: ModuleIntent) => setLayout((current) => ({ ...current, locked: toggle(current.locked, intent) })),
    toggleCollapsed: (id: string) => setLayout((current) => ({ ...current, collapsed: current.collapsed.includes(id) ? current.collapsed.filter((item) => item !== id) : [...current.collapsed, id] })),
    // Removing a module also unlocks and unpins it, so it doesn't come back on the next page
    remove: (page: string, id: string) => setLayout((current) => ({
      ...current,
      locked: without(current.locked, id),
      pinned: { ...current.pinned, [page]: without(current.pinned[page], id) },
      hidden: { ...current.hidden, [page]: [...(current.hidden[page] ?? []).filter((item) => item !== id), id] },
    })),
    // A module the nurse asked for is pinned to the page they asked on
    keep: (page: string, intent: ModuleIntent) => setLayout((current) => ({
      ...current,
      hidden: { ...current.hidden, [page]: (current.hidden[page] ?? []).filter((item) => item !== intent.id) },
      pinned: { ...current.pinned, [page]: [...without(current.pinned[page], intent.id), intent] },
    })),
    restore: setLayout,
  };
}
