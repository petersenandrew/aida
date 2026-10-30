import { useEffect, useState } from 'react';
import type { NurseContext } from '@app/contracts';
import { sidebarViewSchema, type SidebarView } from '@app/contracts/sidebar';

// Asks the sidebar server for a view whenever the patient or the nurse's context changes.
export function useSidebarView(patientId: string | null, context: NurseContext) {
  const [view, setView] = useState<SidebarView | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!patientId) return;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    fetch(`/api/sidebar/patients/${encodeURIComponent(patientId)}/view`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(context),
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
        setView(sidebarViewSchema.parse(await response.json()));
      })
      .catch((reason: Error) => {
        if (!controller.signal.aborted) setError(reason.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [patientId, context]);
  return { view, loading, error };
}
