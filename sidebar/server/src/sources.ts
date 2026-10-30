import type { NurseContext, PatientChart } from '@app/contracts';
import type { ChartSource } from '@app/contracts/sidebar';
import type { UiComponent } from '@app/sidebar-catalog';

const at = (activity: string, subtab: string | null = null): NurseContext => ({ activity, subtab });
// "2026-10-18T10:30:00" -> "10/18 10:30"
const shortTime = (time: string) => `${time.slice(5, 10).replace('-', '/')} ${time.slice(11, 16)}`;
const marSubtab = { scheduled: 'Scheduled', continuous: 'Continuous', prn: 'PRN' } as Record<string, string>;

// Every chart record a component may cite, keyed by the id the snapshot shows the model, with
// where it lives in the EHR. To link a new kind of record, add it here and give it an id in snapshot.ts.
export function chartSources(chart: PatientChart) {
  const sources = new Map<string, ChartSource>();
  sources.set(chart.patient.id, { label: 'Allergies, code status and isolation', location: at('Navigators', 'Admission Navigator') });
  for (const item of chart.encounters) sources.set(item.id, { label: `${item.type}: ${item.reason}`, location: at('Chart Review', 'Encounters') });
  for (const item of chart.conditions) sources.set(item.id, { label: item.display, location: at('Navigators', 'Admission Navigator') });
  for (const item of chart.observations) {
    sources.set(item.id, {
      label: `${item.code.display} ${item.value} ${item.unit} · ${shortTime(item.effectiveAt)}`,
      location: item.category === 'vital-signs' ? at('Flowsheets', 'Vitals') : at('Results Review', 'Labs'),
    });
  }
  for (const item of chart.medications) {
    sources.set(item.id, { label: `${item.display} ${item.dose} ${item.frequency}`, location: item.kind === 'home' ? at('Chart Review', 'Meds') : at('MAR', marSubtab[item.kind] ?? null) });
  }
  for (const item of chart.orders) sources.set(item.id, { label: `${item.display} (${item.status})`, location: at('Orders', item.status === 'signed-held' ? 'Signed & Held' : 'Orders') });
  for (const item of chart.tasks) sources.set(item.id, { label: `${item.label} (${item.completed ? 'done' : 'open'})`, location: at('Navigators', 'Discharge Navigator') });
  for (const item of chart.notes) sources.set(item.id, { label: `${item.type} · ${shortTime(item.createdAt)}`, location: at('Notes', 'All Notes') });
  return sources;
}

// Checks every citation against the chart. Ids that match no record are removed, which leaves the
// item flagged as unsourced in the sidebar rather than linking somewhere wrong.
export function resolveSources(components: UiComponent[], index: Map<string, ChartSource>) {
  const sources: Record<string, ChartSource> = {};
  const invalid: string[] = [];
  let unsourced = 0;
  const check = (refs: string[]) => {
    const valid = refs.filter((ref) => {
      const source = index.get(ref);
      if (source) sources[ref] = source;
      else invalid.push(ref);
      return Boolean(source);
    });
    if (valid.length === 0) unsourced += 1;
    return valid;
  };
  const resolved = components.map((component) => ('items' in component
    ? { ...component, items: (component.items as { sources: string[] }[]).map((item) => ({ ...item, sources: check(item.sources) })) }
    : { ...component, sources: check(component.sources) })) as UiComponent[];
  return { components: resolved, sources, invalid, unsourced };
}
