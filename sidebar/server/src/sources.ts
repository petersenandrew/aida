import { createHash } from 'node:crypto';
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
  sources.set(chart.patient.id, { label: 'Allergies, code status and isolation', location: at('Navigators', 'Admission') });
  for (const item of chart.encounters) sources.set(item.id, { label: `${item.type}: ${item.reason}`, location: at('Chart Review', 'Encounters') });
  for (const item of chart.conditions) sources.set(item.id, { label: item.display, location: at('Navigators', 'Admission') });
  for (const item of chart.observations) {
    sources.set(item.id, {
      label: `${item.code.display} ${item.value} ${item.unit} · ${shortTime(item.effectiveAt)}`,
      location: item.category === 'vital-signs' ? at('Flowsheets', 'Vitals') : at('Results', 'Labs'),
    });
  }
  for (const item of chart.medications) {
    sources.set(item.id, { label: `${item.display} ${item.dose} ${item.frequency}`, location: item.kind === 'home' ? at('Chart Review', 'Meds') : at('MAR', marSubtab[item.kind] ?? null) });
  }
  for (const item of chart.orders) sources.set(item.id, { label: `${item.display} (${item.status})`, location: item.category === 'Referrals' ? at('Chart Review', 'Referrals') : at('Orders', item.status === 'signed-held' ? 'Signed & Held' : item.status === 'active' ? 'Active' : 'Order Review') });
  for (const item of chart.tasks) sources.set(item.id, { label: `${item.label} (${item.completed ? 'done' : 'open'})`, location: at('Navigators', 'Discharge') });
  for (const item of chart.notes) sources.set(item.id, { label: `${item.type} · ${shortTime(item.createdAt)}`, location: at('Notes', 'All Notes'), recordId: item.id });
  const medications = new Map(chart.medications.map((item) => [item.id, item]));
  for (const item of chart.administrations) {
    const medication = medications.get(item.medicationId);
    sources.set(item.id, { label: `${medication?.display ?? 'Dose'} ${item.dose} · ${item.status} · ${shortTime(item.administeredAt ?? item.scheduledAt)}`, location: at('MAR', marSubtab[medication?.kind ?? ''] ?? null) });
  }
  for (const item of chart.intakeOutput) sources.set(item.id, { label: `${item.direction === 'intake' ? 'Intake' : 'Output'} ${item.type} ${item.volumeMl} mL · ${shortTime(item.recordedAt)}`, location: at('Flowsheets', 'Intake/Output') });
  for (const item of chart.assessments) sources.set(item.id, { label: `${item.group}: ${item.finding}`, location: at('Flowsheets', assessmentSubtab(item.group)) });
  for (const item of chart.ldas) sources.set(item.id, { label: `${item.type} · ${item.site}`, location: at('Flowsheets', 'LDA') });
  for (const item of chart.assignments) sources.set(item.id, { label: 'Care team assignment', location: at('Teams', 'Treatment Team') });
  for (const item of chart.reports) sources.set(item.id, { label: `${item.display} (${item.status})`, location: at('Chart Review', reportSubtab[item.category]) });
  for (const item of chart.worklist) sources.set(item.id, { label: item.label, location: worklistPlace[item.kind] });
  return sources;
}

// The flowsheet a documented row lives on
function assessmentSubtab(group: string) {
  if (/^education|teach-back|learner|learning/i.test(group)) return 'Education';
  if (/^pain|sedation|rass/i.test(group)) return 'Pain';
  if (/fall|braden|bed alarm|precautions|restraint/i.test(group)) return 'Safety';
  if (/bathing|oral care|meal|ambulation|assistance level|assistive device|sleep|hours slept|linen|peri care/i.test(group)) return 'ADLs';
  if (/o2 device/i.test(group)) return 'Vitals';
  return 'Shift Assessment';
}

const reportSubtab: Record<PatientChart['reports'][number]['category'], string> = {
  imaging: 'Imaging', microbiology: 'Labs', cardiology: 'ECG', procedure: 'Procedures', surgery: 'Procedures', pathology: 'Labs',
};
const worklistPlace: Record<PatientChart['worklist'][number]['kind'], NurseContext> = {
  'unacknowledged-order': at('Orders', 'Active'),
  'panic-result': at('Results', 'Labs'),
  'pain-reassessment': at('Flowsheets', 'Shift Assessment'),
  'shift-documentation': at('Flowsheets', 'Shift Assessment'),
  'admission-documentation': at('Navigators', 'Admission'),
};

// A short fingerprint of each chart record's content, by id: it changes only when the EHR changes
// the record, so the sidebar can tell a real chart change from a card merely written differently
export function recordVersions(chart: PatientChart) {
  const versions = new Map<string, string>();
  const fingerprint = (value: unknown) => createHash('sha1').update(JSON.stringify(value)).digest('base64url').slice(0, 12);
  versions.set(chart.patient.id, fingerprint(chart.patient));
  const { patient: _patient, encounter: _encounter, ...lists } = chart;
  for (const list of Object.values(lists)) for (const item of list) versions.set(item.id, fingerprint(item));
  return versions;
}

// When each chart record was last charted (written, given, resulted, completed or ended), by id
export function recordTimes(chart: PatientChart) {
  const times = new Map<string, string>();
  const set = (id: string, ...stamps: (string | null | undefined)[]) => {
    const latest = stamps.filter((stamp): stamp is string => Boolean(stamp)).sort().at(-1);
    if (latest) times.set(id, latest);
  };
  for (const item of chart.conditions) set(item.id, item.notedAt);
  for (const item of chart.observations) set(item.id, item.effectiveAt);
  for (const item of chart.medications) set(item.id, item.startedAt, item.endedAt);
  for (const item of chart.administrations) set(item.id, item.administeredAt);
  for (const item of chart.orders) set(item.id, item.orderedAt, item.endedAt);
  for (const item of chart.tasks) set(item.id, item.completedAt);
  for (const item of chart.notes) set(item.id, item.createdAt);
  for (const item of chart.reports) set(item.id, item.performedAt);
  for (const item of chart.assessments) set(item.id, item.recordedAt);
  for (const item of chart.intakeOutput) set(item.id, item.recordedAt);
  for (const item of chart.ldas) set(item.id, item.placedAt, item.removedAt);
  for (const item of chart.worklist) set(item.id, item.completedAt);
  return times;
}

// Checks every citation against the chart. Ids that match no record are removed; a fact left with no
// valid source is dropped (no source, no patient fact), and a card left with no facts is omitted.
export function resolveSources(components: UiComponent[], index: Map<string, ChartSource>) {
  const invalid: string[] = [];
  let dropped = 0;
  const valid = (refs: string[]) => refs.filter((ref) => {
    if (index.has(ref)) return true;
    invalid.push(ref);
    return false;
  });
  const resolved = components.flatMap((component) => {
    const items = component.items.map((item) => ({ ...item, sources: valid(item.sources) })).filter((item) => {
      if (item.sources.length) return true;
      dropped += 1;
      return false;
    });
    return items.length ? [{ ...component, items } as UiComponent] : [];
  });
  return { components: resolved, invalid, dropped };
}
