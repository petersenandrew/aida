import { useEffect, useRef, useState } from 'react';
import type { NurseContext } from '@app/contracts';
import { sidebarErrorSchema, sidebarViewSchema, type DebugStep, type ModuleIntent, type SidebarView } from '@app/contracts/sidebar';
import { logDebug } from './debugLog';

let requestCount = 0;

// Asks the sidebar server for a view whenever the patient or the nurse's context changes, or on refresh().
// hidden (modules removed from this page) and kept (locked and pinned modules, which the model
// regenerates) go with each request but don't trigger one: removing hides a module at once, and
// pinning keeps the content already shown; the next view is composed with both.
export function useSidebarView(patientId: string | null, context: NurseContext, hidden: string[], kept: ModuleIntent[]) {
  const hiddenRef = useRef(hidden);
  hiddenRef.current = hidden;
  const keptRef = useRef(kept);
  keptRef.current = kept;
  const [view, setView] = useState<SidebarView | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // Steps from the latest response, success or failure; only sent when the server has debug on
  const [debug, setDebug] = useState<DebugStep[] | undefined>();
  // refresh() bumps the token; it counts as handled only once a refreshed view arrives, so a
  // cancelled attempt (or React's dev-mode double run) still sends the refresh
  const [refreshToken, setRefreshToken] = useState(0);
  const handledRefresh = useRef(0);
  useEffect(() => {
    if (!patientId) return;
    const controller = new AbortController();
    const step = `view-${++requestCount}`;
    const started = performance.now();
    const seconds = () => `${((performance.now() - started) / 1000).toFixed(1)} s`;
    const refresh = refreshToken !== handledRefresh.current;
    setLoading(true);
    setError('');
    logDebug('start', `${refresh ? 'Refreshing' : 'Waiting for'} the view for ${[context.activity, context.subtab].filter(Boolean).join(' / ')}`, step);
    fetch(`/api/sidebar/patients/${encodeURIComponent(patientId)}/view${refresh ? '?refresh=true' : ''}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ context, hidden: hiddenRef.current, kept: keptRef.current }),
      signal: controller.signal,
    })
      .then(async (response) => {
        const body = await response.json().catch(() => null);
        if (!response.ok) {
          const failure = sidebarErrorSchema.safeParse(body);
          setDebug(failure.data?.debug);
          throw new Error(failure.data?.error ?? `${response.status} ${response.statusText}`);
        }
        const next = sidebarViewSchema.parse(body);
        if (refresh) handledRefresh.current = refreshToken;
        setView(next);
        setDebug(next.debug);
        logDebug('done', `View shown · ${seconds()}`, step);
      })
      .catch((reason: Error) => {
        if (controller.signal.aborted) {
          logDebug('done', 'Cancelled: the tab changed before the view arrived', step);
          return;
        }
        setError(reason.message);
        logDebug('error', `View failed after ${seconds()}: ${reason.message}`, step);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [patientId, context, refreshToken]);
  return { view, loading, error, debug, refreshToken, refresh: () => setRefreshToken((token) => token + 1) };
}
