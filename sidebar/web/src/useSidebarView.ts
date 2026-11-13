import { useEffect, useRef, useState } from 'react';
import type { NurseContext } from '@app/contracts';
import { sidebarErrorSchema, viewStreamEventSchema, type ChartSource, type DebugStep, type ModuleIntent, type SidebarView } from '@app/contracts/sidebar';
import type { UiComponent } from '@app/sidebar-catalog';
import { logDebug } from './debugLog';

// ?demo=1 (set by the EHR's demo mode) asks the demo API, which shows rule-built views without calling a model
export const sidebarApi = new URLSearchParams(location.search).get('demo') === '1' ? '/api/sidebar/demo' : '/api/sidebar';

let requestCount = 0;
// How long the nurse stays on a tab before its view is asked for
const settleMs = 300;

// The modules of a view still being written, shown as they arrive
export type PartialView = { components: UiComponent[]; sources: Record<string, ChartSource> };

// Asks the sidebar server for a view whenever the patient or the nurse's context changes, or on refresh().
// hidden (modules removed from this page) and kept (locked and pinned modules, which the model
// regenerates) go with each request but don't trigger one: removing hides a module at once, and
// pinning keeps the content already shown; the next view is composed with both.
// The view streams in: partial holds the modules written so far, until the finished view replaces them.
export function useSidebarView(patientId: string | null, context: NurseContext, hidden: string[], kept: ModuleIntent[], seenThrough: string | null) {
  const hiddenRef = useRef(hidden);
  hiddenRef.current = hidden;
  const keptRef = useRef(kept);
  keptRef.current = kept;
  const seenRef = useRef(seenThrough);
  seenRef.current = seenThrough;
  const [view, setView] = useState<SidebarView | null>(null);
  const [partial, setPartial] = useState<PartialView | null>(null);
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
    setPartial(null);
    logDebug('start', `${refresh ? 'Refreshing' : 'Waiting for'} the view for ${[context.activity, context.subtab].filter(Boolean).join(' / ')}`, step);
    // Asks once the nurse has stayed on the tab a moment: the server is billed for the whole chart as
    // soon as it asks the model, so a tab the nurse only passes through shouldn't cost a view
    const timer = setTimeout(() => fetch(`${sidebarApi}/patients/${encodeURIComponent(patientId)}/view?stream=1${refresh ? '&refresh=true' : ''}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ context, hidden: hiddenRef.current, kept: keptRef.current, seenThrough: seenRef.current }),
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok || !response.body) {
          const failure = sidebarErrorSchema.safeParse(await response.json().catch(() => null));
          setDebug(failure.data?.debug);
          throw new Error(failure.data?.error ?? `${response.status} ${response.statusText}`);
        }
        // One JSON line per event: modules as they're written, then the finished view or an error
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += value;
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const line of lines.filter(Boolean)) {
            const event = viewStreamEventSchema.parse(JSON.parse(line));
            if (event.event === 'module') {
              if (!controller.signal.aborted) setPartial((current) => ({ components: [...(current?.components ?? []), event.component], sources: { ...current?.sources, ...event.sources } }));
              logDebug('info', `Module "${event.component.title}" arrived · ${seconds()}`);
            } else if (event.event === 'error') {
              setDebug(event.debug);
              throw new Error(event.error);
            } else {
              if (refresh) handledRefresh.current = refreshToken;
              setView(event.view);
              setPartial(null);
              setDebug(event.view.debug);
              logDebug('done', `View shown · ${seconds()}`, step);
            }
          }
        }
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
      }), refresh ? 0 : settleMs);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [patientId, context, refreshToken]);
  return { view, partial, loading, error, debug, refreshToken, refresh: () => setRefreshToken((token) => token + 1) };
}
