import type { Administration, Medication, Observation, PatientChart, Task } from '@app/contracts';

// Props every activity view receives from ActivityBody.
export type ViewProps = {
  chart: PatientChart;
  practitioners: Map<string, string>;
  subtab: string;
  // A record to select first, from a sidebar source link
  recordId?: string;
  compact: boolean;
  onToggleTask: (task: Task) => void;
  // Switch this activity to another of its sub-tabs (report links inside a page)
  onSubtab: (subtab: string) => void;
  // Open another activity in the center pane
  onOpen: (activity: string, subtab?: string) => void;
};

const HOUR = 3_600_000;

export const nameOf = (practitioners: Map<string, string>, id: string | null) => !id ? '—' : practitioners.get(id) ?? (id === 'external' ? 'Outside provider' : id);
export const initialsOf = (practitioners: Map<string, string>, id: string | null) => nameOf(practitioners, id).replace(/^Dr\. /, '').split(',')[0].split(' ').map((part) => part[0]).join('');

export const flagOf = (item: Pick<Observation, 'value' | 'referenceRange'>) => item.value < item.referenceRange.low ? 'L' : item.value > item.referenceRange.high ? 'H' : '';
// Results reported to one decimal keep it (potassium 4.0, not 4)
const oneDecimal = new Set(['potassium', 'creatinine', 'calcium', 'magnesium', 'phosphorus', 'wbc', 'hemoglobin-f', 'hemoglobin-m', 'hematocrit-f', 'hematocrit-m', 'hba1c', 'cea', 'pt', 'inr', 'temperature', 'weight']);
export const formatNumber = (code: string, value: number) => oneDecimal.has(code) ? value.toFixed(1) : String(value);
export const formatValue = (item: Observation) => item.code.code === 'o2-flow' && item.value === 0 ? 'RA' : formatNumber(item.code.code, item.value);
export const formatRange = (item: Observation) => item.referenceRange.low === 0 ? `≤ ${item.referenceRange.high}` : `${item.referenceRange.low}–${item.referenceRange.high}`;

// Seed data is static, so "now" is the newest charted event rather than the wall clock
export function chartNow(chart: PatientChart) {
  const stamps = [
    ...chart.observations.map((item) => item.effectiveAt),
    ...chart.administrations.flatMap((item) => item.administeredAt ? [item.administeredAt] : []),
    ...chart.notes.map((item) => item.createdAt),
  ];
  return Math.max(...stamps.map((stamp) => new Date(stamp).getTime()));
}
// Epoch milliseconds back to the local "YYYY-MM-DDTHH:mm:ss" form the chart uses
export const localStamp = (ms: number) => new Date(ms).toLocaleString('sv').replace(' ', 'T');
export const withinHours = (stamp: string, now: number, hours: number) => now - new Date(stamp).getTime() <= hours * HOUR && new Date(stamp).getTime() <= now;

export function groupBy<T>(items: T[], key: (item: T) => string): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(key(item), [...(groups.get(key(item)) ?? []), item]);
  return [...groups];
}

export const newestFirst = (stamps: string[]) => [...new Set(stamps)].sort().reverse();
export const byNewest = <T,>(stamp: (item: T) => string) => (a: T, b: T) => stamp(b).localeCompare(stamp(a));

export const labs = (chart: PatientChart) => chart.observations.filter((item) => item.category === 'laboratory');
export const vitals = (chart: PatientChart) => chart.observations.filter((item) => item.category === 'vital-signs');

// Newest observation of each code, in first-seen order (observations arrive newest first)
export function latestByCode(observations: Observation[]) {
  const latest = new Map<string, Observation>();
  for (const item of observations) if (!latest.has(item.code.code)) latest.set(item.code.code, item);
  return [...latest.values()];
}

// Labs worth trending first: the usual drivers of inpatient decisions, then anything else that was abnormal
const keyLabs = ['creatinine', 'bnp', 'potassium', 'magnesium', 'hemoglobin-f', 'hemoglobin-m', 'wbc', 'sodium', 'troponin'];
export function trendableLabs(observations: Observation[], limit: number) {
  const series = groupBy(observations.filter((item) => item.category === 'laboratory' && item.code.code !== 'poc-glucose'), (item) => item.code.code).filter(([, items]) => items.length > 1 && items.some((item) => flagOf(item)));
  const rank = (code: string) => keyLabs.includes(code) ? keyLabs.indexOf(code) : keyLabs.length;
  return series.sort(([a], [b]) => rank(a) - rank(b)).slice(0, limit);
}

export const medicationKindLabel: Record<Medication['kind'], string> = { scheduled: 'Scheduled', continuous: 'Continuous infusions', prn: 'PRN', home: 'Prior to admission' };
export const sig = (med: Medication) => `${med.dose} ${med.route} ${med.frequency}`.trim();
export const administrationsFor = (chart: PatientChart, med: Medication) => chart.administrations.filter((item) => item.medicationId === med.id);
export const administrationLabel: Record<Administration['status'], string> = {
  given: 'Given', due: 'Due', held: 'Held', refused: 'Refused', 'new-bag': 'New bag', 'rate-change': 'Rate change', 'rate-verified': 'Rate verified', stopped: 'Stopped',
};

// The shift a time belongs to: day 07:00–18:59, night 19:00–06:59 (filed under the date the shift started)
export function shiftOf(stamp: string) {
  const date = new Date(stamp);
  const hour = date.getHours();
  if (hour < 7) date.setDate(date.getDate() - 1);
  const day = localStamp(date.getTime()).slice(0, 10);
  return { key: `${day}-${hour >= 7 && hour < 19 ? 'D' : 'N'}`, day, label: hour >= 7 && hour < 19 ? '07–19' : '19–07' };
}

// Days of the current encounter, from the admission date through the newest charted day
export function encounterDays(chart: PatientChart) {
  const start = new Date(chart.encounter?.startedAt ?? chart.observations[chart.observations.length - 1].effectiveAt);
  start.setHours(0, 0, 0, 0);
  const end = chartNow(chart);
  const days: string[] = [];
  for (const day = new Date(start); day.getTime() <= end; day.setDate(day.getDate() + 1)) days.push(localStamp(day.getTime()).slice(0, 10));
  return days;
}

export const statusTone = (status: string) => {
  const value = status.toLowerCase();
  if (['abnormal', 'held', 'pended', 'due', 'preliminary', 'pending', 'signed-held', 'needs cosign', 'second notice due', 'in-progress'].includes(value)) return 'warn';
  if (['discontinued', 'refused', 'resolved', 'finished', 'stopped', 'removed'].includes(value)) return 'muted';
  if (['active', 'given', 'signed', 'final', 'completed', 'new-bag', 'rate-change', 'rate-verified', 'planned', 'scanned'].includes(value)) return 'ok';
  return 'neutral';
};
