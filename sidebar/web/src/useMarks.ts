import { useEffect, useState } from 'react';

// Items the nurse marked in the sidebar, by module and item text, so a regenerated module keeps
// them: checklist items ticked off, or updates cleared from the summary. Marks only change the
// sidebar, never the chart. Kept in this browser per patient; without storage they last until reload.
export type Marks = { has: (module: string, text: string) => boolean; toggle: (module: string, text: string) => void; add: (module: string, text: string) => void };

const keyOf = (module: string, text: string) => `${module}\n${text}`;

function load(storageKey: string | null): string[] {
  try {
    return storageKey ? JSON.parse(localStorage.getItem(storageKey) ?? '[]') as string[] : [];
  } catch {
    return [];
  }
}

export function useMarks(kind: 'checks' | 'cleared', patientId: string | null): Marks {
  const storageKey = patientId && `aida-sidebar-${kind}:${patientId}`;
  const [marked, setMarked] = useState(() => load(storageKey));
  useEffect(() => {
    if (!storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(marked));
    } catch {
      // Storage is blocked; marks last until the sidebar reloads
    }
  }, [storageKey, marked]);
  return {
    has: (module, text) => marked.includes(keyOf(module, text)),
    toggle: (module, text) => setMarked((current) => (current.includes(keyOf(module, text)) ? current.filter((item) => item !== keyOf(module, text)) : [...current, keyOf(module, text)])),
    add: (module, text) => setMarked((current) => (current.includes(keyOf(module, text)) ? current : [...current, keyOf(module, text)])),
  };
}
