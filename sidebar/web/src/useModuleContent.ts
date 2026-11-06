import { useEffect, useRef, useState } from 'react';
import type { NurseContext } from '@app/contracts';
import { moduleResponseSchema, sidebarErrorSchema, type ChartSource, type SidebarView } from '@app/contracts/sidebar';
import type { UiComponent } from '@app/sidebar-catalog';
import { logDebug } from './debugLog';

// A module's latest content, and the chart version it was made from. component is null when the
// module has nothing to show; error is set when it couldn't be loaded.
export type ModuleContent = { component: UiComponent | null; sources: Record<string, ChartSource>; chartVersion: string; error?: string };

// Keeps content for the modules the nurse pinned, locked or added. Every view's modules are kept as
// they arrive; the rest are fetched one by one, and fetched again when the chart changes, so they
// keep their place but stay current. Nothing is fetched while paused (the sidebar is frozen).
export function useModuleContent(patientId: string | null, view: SidebarView | null, wanted: string[], context: NurseContext, paused: boolean, refreshToken: number) {
  const [content, setContent] = useState<Record<string, ModuleContent>>({});
  const [loading, setLoading] = useState<string[]>([]);
  const inFlight = useRef(new Set<string>());
  const handledRefresh = useRef(refreshToken);

  useEffect(() => {
    if (!view) return;
    setContent((current) => {
      const next = { ...current };
      for (const component of view.components) next[component.module] = { component, sources: view.sources, chartVersion: view.chartVersion };
      return next;
    });
  }, [view]);

  const chartVersion = view?.chartVersion;
  const wantedKey = wanted.join(',');
  useEffect(() => {
    if (!patientId || !chartVersion || paused) return;
    // A refresh asks again for every wanted module the view didn't just bring
    const refresh = refreshToken !== handledRefresh.current;
    handledRefresh.current = refreshToken;
    const inView = new Set(view?.components.map((component) => component.module));
    const stale = wanted.filter((id) => !inFlight.current.has(id) && (refresh ? !inView.has(id) : content[id]?.chartVersion !== chartVersion));
    for (const id of stale) {
      inFlight.current.add(id);
      setLoading((current) => [...current, id]);
      const step = `module-${id}-${Date.now()}`;
      logDebug('start', `Fetching module ${id}${refresh ? ' (refresh)' : ''}`, step);
      fetch(`/api/sidebar/patients/${encodeURIComponent(patientId)}/modules/${encodeURIComponent(id)}${refresh ? '?refresh=true' : ''}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ context }),
      })
        .then(async (response) => {
          const body = await response.json().catch(() => null);
          if (!response.ok) throw new Error(sidebarErrorSchema.safeParse(body).data?.error ?? `${response.status} ${response.statusText}`);
          const parsed = moduleResponseSchema.parse(body);
          setContent((current) => ({ ...current, [id]: { component: parsed.component, sources: parsed.sources, chartVersion: parsed.chartVersion } }));
          logDebug('done', `Module ${id} loaded`, step);
        })
        .catch((reason: Error) => {
          // Marked with this chart version so it isn't retried until the chart changes or the nurse refreshes
          setContent((current) => ({ ...current, [id]: { component: current[id]?.component ?? null, sources: current[id]?.sources ?? {}, chartVersion, error: reason.message } }));
          logDebug('error', `Module ${id} failed: ${reason.message}`, step);
        })
        .finally(() => {
          inFlight.current.delete(id);
          setLoading((current) => current.filter((item) => item !== id));
        });
    }
    // context is only read when a fetch starts: a new tab alone doesn't make content stale
  }, [patientId, chartVersion, paused, wantedKey, content, refreshToken]);

  return { content, loading };
}
