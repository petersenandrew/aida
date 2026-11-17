// A patient's whole stay as one timeline, cut at one of the demo's discharge stages: at seed time,
// and again whenever the demo's stage menu moves the patient to another stage.
//
// Every record carries the times that decide what the chart showed at a given moment: when it was
// ordered, charted, resulted, completed or ended. sliceAt() keeps what had happened by a stage's
// cutoff and rewinds what hadn't (a later dose becomes due, a culture still pending, a task still
// open). Pre-admission facts live once in the timeline, so all four stages stay in step. Record ids
// are the same at every stage, so moving a patient to a later stage reads as the chart changing.
import type {
  Administration, Assessment, Assignment, Bookmark, ChartDocument, Condition, Encounter, Episode, IntakeOutput, Lda, Medication, Note,
  Observation, Order, Patient, Report, Task, WorklistItem,
} from '@app/contracts';

// Local wall-clock time, "2026-10-27T15:10:00"
export type Stamp = string;
type Own<T> = Omit<T, 'patientId'>;

export type TimelineMedication = Omit<Own<Medication>, 'status' | 'endedAt'> & {
  // Status from the start; changes and the end override it once they've happened
  status?: Medication['status'];
  changes?: { at: Stamp; status: Medication['status']; comment?: string }[];
  endedAt?: Stamp;
  endStatus?: 'discontinued' | 'completed';
  // Why it ended; shown only once it has, so earlier stages don't see the future
  endComment?: string;
};
export type TimelineOrder = Omit<Own<Order>, 'status' | 'endedAt' | 'cosignedAt' | 'releaseOn'> & {
  status?: Order['status'];
  changes?: { at: Stamp; status: Order['status']; detail?: string }[];
  endedAt?: Stamp;
  endStatus?: 'completed' | 'discontinued';
  cosignedAt?: Stamp;
  releaseOn?: string;
};
// A report as it read at each point: collected, preliminary, final, addended
export type TimelineReport = Omit<Own<Report>, 'status' | 'findings' | 'impression' | 'measurements'> & {
  versions: { at: Stamp; status: Report['status']; findings: string; impression: string; measurements?: Report['measurements'] }[];
};
export type TimelineAdministration = Omit<Own<Administration>, 'administeredAt' | 'performerId' | 'comment'> & { administeredAt?: Stamp | null; performerId?: string | null; comment?: string };

export type Timeline = {
  // The patient's id, and the prefix of their records' ids
  key: string;
  // Cutoff for each stage, in order
  stages: { name: string; at: Stamp }[];
  patient: Omit<Patient, 'id'>;
  // Profile and code status changes during the stay (location, expected discharge, isolation)
  changes: { at: Stamp; profile?: Partial<Patient['profile']>; codeStatus?: string }[];
  // Scheduled visits appear once booked
  encounters: (Own<Encounter> & { bookedAt?: Stamp })[];
  assignments: (Omit<Own<Assignment>, 'endedAt'> & { endedAt?: Stamp })[];
  observations: Own<Observation>[];
  conditions: (Omit<Own<Condition>, 'status'> & { resolvedAt?: Stamp })[];
  medications: TimelineMedication[];
  administrations: TimelineAdministration[];
  orders: TimelineOrder[];
  reports: TimelineReport[];
  intakeOutput: Own<IntakeOutput>[];
  assessments: Own<Assessment>[];
  ldas: (Omit<Own<Lda>, 'removedAt'> & { removedAt?: Stamp })[];
  documents: Own<ChartDocument>[];
  episodes: (Omit<Own<Episode>, 'endedAt' | 'status'> & { endedAt?: Stamp })[];
  bookmarks: Own<Bookmark>[];
  notes: Own<Note>[];
  // Discharge checklist items appear when discharge planning starts (createdAt)
  tasks: (Pick<Task, 'id' | 'label'> & { createdAt: Stamp; completedAt?: Stamp; completedBy?: string })[];
  worklist: (Omit<Own<WorklistItem>, 'completedAt'> & { createdAt: Stamp; completedAt?: Stamp })[];
};

// How far past the cutoff a not-yet-given dose still shows on the MAR as due
const dueWindowHours = 12;

// Chart times have no zone, so time math runs in UTC and is written back the same way
export const addMinutes = (stamp: Stamp, minutes: number): Stamp => new Date(Date.parse(`${stamp}Z`) + minutes * 60_000).toISOString().slice(0, 19);

// The chart as it stood at stage `index` (0-based), shaped like a seed file
export function sliceAt(timeline: Timeline, index: number) {
  const stage = timeline.stages[index];
  const cut = stage.at;
  const patientId = timeline.key;
  const id = (value: string) => `${patientId}-${value}`;
  const by = (stamp: Stamp | undefined | null): stamp is Stamp => Boolean(stamp) && stamp! <= cut;
  const latest = <T extends { at: Stamp }>(items: T[] | undefined) => (items ?? []).filter((item) => by(item.at)).at(-1);

  let { profile, codeStatus } = timeline.patient;
  for (const change of timeline.changes.filter((item) => by(item.at))) {
    profile = { ...profile, ...change.profile };
    codeStatus = change.codeStatus ?? codeStatus;
  }
  const patient: Patient = { ...timeline.patient, id: patientId, profile, codeStatus };

  const medicationStatus = (med: TimelineMedication): Medication['status'] => by(med.endedAt) ? med.endStatus ?? 'discontinued' : latest(med.changes)?.status ?? med.status ?? 'active';
  const medications: Medication[] = timeline.medications.filter((med) => by(med.startedAt)).map(({ changes, endStatus: _end, endComment, ...med }) => ({
    ...med, id: id(med.id), patientId, status: medicationStatus({ ...med, changes, endStatus: _end }), endedAt: by(med.endedAt) ? med.endedAt : null,
    comment: (by(med.endedAt) ? endComment : undefined) ?? latest(changes)?.comment ?? med.comment,
  }));
  const activeAtCut = new Set(timeline.medications.filter((med) => by(med.startedAt) && !by(med.endedAt) && medicationStatus(med) === 'active').map((med) => med.id));
  const kindOf = new Map(timeline.medications.map((med) => [med.id, med.kind]));

  const administrations: Administration[] = timeline.administrations.flatMap((item) => {
    const charted = item.administeredAt ?? item.scheduledAt;
    const base = { ...item, id: id(item.id), patientId, medicationId: id(item.medicationId) };
    if (by(charted) && kindOf.has(item.medicationId) && by(timeline.medications.find((med) => med.id === item.medicationId)!.startedAt)) {
      return [{ ...base, administeredAt: item.administeredAt ?? null, performerId: item.performerId ?? null, comment: item.comment ?? '' }];
    }
    // Not given yet: still on the MAR as due if the order is active and the dose is close
    const soon = item.scheduledAt <= addMinutes(cut, dueWindowHours * 60);
    if (soon && activeAtCut.has(item.medicationId) && kindOf.get(item.medicationId) !== 'continuous') {
      return [{ ...base, status: 'due' as const, administeredAt: null, performerId: null, comment: '' }];
    }
    return [];
  });

  const orders: Order[] = timeline.orders.filter((order) => by(order.orderedAt)).map(({ changes, endStatus, ...order }) => {
    const change = latest(changes);
    return {
      ...order, id: id(order.id), patientId,
      status: by(order.endedAt) ? endStatus ?? 'completed' : change?.status ?? order.status ?? 'active',
      detail: change?.detail ?? order.detail,
      endedAt: by(order.endedAt) ? order.endedAt : null,
      cosignedAt: by(order.cosignedAt) ? order.cosignedAt : null,
      releaseOn: order.releaseOn ?? null,
    };
  });

  const reports: Report[] = timeline.reports.flatMap(({ versions, ...report }) => {
    const version = latest(versions);
    if (!version) return [];
    return [{ ...report, id: id(report.id), patientId, status: version.status, findings: version.findings, impression: version.impression, measurements: version.measurements ?? [] }];
  });

  return {
    patient,
    encounters: timeline.encounters.filter((item) => item.bookedAt ? by(item.bookedAt) : by(item.startedAt)).map(({ bookedAt: _booked, ...item }) => ({
      ...item, id: id(item.id), patientId, endedAt: by(item.endedAt) ? item.endedAt : null,
      // Today's admission stays open through every stage; the patient leaves after the last cutoff
      status: item.status === 'finished' && !by(item.endedAt) ? 'in-progress' as const : item.status,
    })),
    assignments: timeline.assignments.filter((item) => by(item.startedAt)).map((item) => ({ ...item, id: id(item.id), patientId, endedAt: by(item.endedAt) ? item.endedAt : null })),
    observations: timeline.observations.filter((item) => by(item.effectiveAt)).map((item) => ({ ...item, id: id(item.id), patientId })),
    conditions: timeline.conditions.filter((item) => by(item.notedAt)).map(({ resolvedAt, ...item }) => ({ ...item, id: id(item.id), patientId, status: by(resolvedAt) ? 'resolved' as const : 'active' as const })),
    medications,
    administrations,
    orders,
    reports,
    intakeOutput: timeline.intakeOutput.filter((item) => by(item.recordedAt)).map((item) => ({ ...item, id: id(item.id), patientId })),
    assessments: timeline.assessments.filter((item) => by(item.recordedAt)).map((item) => ({ ...item, id: id(item.id), patientId })),
    ldas: timeline.ldas.filter((item) => by(item.placedAt)).map((item) => ({ ...item, id: id(item.id), patientId, removedAt: by(item.removedAt) ? item.removedAt : null, assessments: item.assessments.filter((entry) => by(entry.recordedAt)) })),
    documents: timeline.documents.filter((item) => by(item.createdAt)).map((item) => ({ ...item, id: id(item.id), patientId })),
    episodes: timeline.episodes.filter((item) => by(item.startedAt)).map((item) => ({ ...item, id: id(item.id), patientId, status: by(item.endedAt) ? 'resolved' as const : 'active' as const, endedAt: by(item.endedAt) ? item.endedAt : null })),
    bookmarks: timeline.bookmarks.filter((item) => by(item.createdAt)).map((item) => ({ ...item, id: id(item.id), patientId })),
    notes: timeline.notes.filter((item) => by(item.createdAt)).map((item) => ({ ...item, id: id(item.id), patientId })),
    tasks: timeline.tasks.filter((item) => by(item.createdAt)).map((item) => {
      const completed = by(item.completedAt);
      return { id: id(item.id), patientId, label: item.label, completed, completedBy: completed ? item.completedBy ?? null : null, completedAt: completed ? item.completedAt! : null };
    }),
    worklist: timeline.worklist.filter((item) => by(item.createdAt)).map(({ createdAt: _created, ...item }) => ({ ...item, id: id(item.id), patientId, completedAt: by(item.completedAt) ? item.completedAt : null })),
  };
}

// ---- Authoring helpers: compact ways to write a stay's many repetitive records ----

// "10/27 15:10" -> "2026-10-27T15:10:00". Dates without a year are in 2026.
export const t = (text: string): Stamp => {
  if (/^\d{4}-/.test(text)) return text.length === 16 ? `${text}:00` : text;
  const [date, time = '00:00'] = text.split(' ');
  const [month, day, year = '2026'] = date.split('/');
  return `${year.length === 2 ? `20${year}` : year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}T${time.padStart(5, '0')}:00`;
};

// Sequential ids per record kind
export function counter() {
  const counts = new Map<string, number>();
  return (prefix: string) => {
    const next = (counts.get(prefix) ?? 0) + 1;
    counts.set(prefix, next);
    return `${prefix}-${String(next).padStart(3, '0')}`;
  };
}

// Who charted at a given time: the shift nurse, or someone else before the patient reached the unit
export type Charter = (stamp: Stamp) => string;
export const shiftNurses = (day: string, night: string, before?: { until: Stamp; who: string }[]): Charter => (stamp) => {
  const early = before?.find((item) => stamp < item.until);
  if (early) return early.who;
  const hour = Number(stamp.slice(11, 13));
  return hour >= 7 && hour < 19 ? day : night;
};

const vitalCodes = {
  temperature: { display: 'Temperature', unit: '°F', low: 97, high: 100.3 },
  'heart-rate': { display: 'Heart rate', unit: 'bpm', low: 60, high: 100 },
  'systolic-bp': { display: 'Systolic BP', unit: 'mmHg', low: 90, high: 140 },
  'diastolic-bp': { display: 'Diastolic BP', unit: 'mmHg', low: 60, high: 90 },
  'resp-rate': { display: 'Respiratory rate', unit: '/min', low: 12, high: 20 },
  'oxygen-sat': { display: 'SpO2', unit: '%', low: 92, high: 100 },
  'o2-flow': { display: 'O2 flow rate', unit: 'L/min', low: 0, high: 6 },
  pain: { display: 'Pain score', unit: '/10', low: 0, high: 3 },
  weight: { display: 'Weight', unit: 'kg', low: 40, high: 150 },
} as const;

// One vitals row: [time, temp °F, HR, systolic, diastolic, RR, SpO2, O2 L/min (0 = room air), pain]. null skips a value.
export type VitalRow = [string, number | null, number | null, number | null, number | null, number | null, number | null, number | null, number | null];
export function vitalRows(rows: VitalRow[], who: Charter, next: (prefix: string) => string): Own<Observation>[] {
  const order = ['temperature', 'heart-rate', 'systolic-bp', 'diastolic-bp', 'resp-rate', 'oxygen-sat', 'o2-flow', 'pain'] as const;
  return rows.flatMap(([time, ...values]) => order.flatMap((code, index) => {
    const value = values[index];
    if (value === null || value === undefined) return [];
    return [vital(t(time), code, value, who(t(time)), next)];
  }));
}
export function vital(stamp: Stamp, code: keyof typeof vitalCodes, value: number, performerId: string, next: (prefix: string) => string): Own<Observation> {
  const info = vitalCodes[code];
  return { id: next('obs'), category: 'vital-signs', panel: 'Vital signs', code: { code, display: info.display }, value, unit: info.unit, referenceRange: { low: info.low, high: info.high }, effectiveAt: stamp, performerId };
}

const labCodes: Record<string, { display: string; unit: string; low: number; high: number; panel: string }> = {
  wbc: { display: 'WBC', unit: 'K/uL', low: 4, high: 11, panel: 'CBC' },
  'hemoglobin-f': { display: 'Hemoglobin', unit: 'g/dL', low: 12, high: 15.5, panel: 'CBC' },
  'hemoglobin-m': { display: 'Hemoglobin', unit: 'g/dL', low: 13.5, high: 17.5, panel: 'CBC' },
  'hematocrit-f': { display: 'Hematocrit', unit: '%', low: 36, high: 46, panel: 'CBC' },
  'hematocrit-m': { display: 'Hematocrit', unit: '%', low: 41, high: 53, panel: 'CBC' },
  platelets: { display: 'Platelets', unit: 'K/uL', low: 150, high: 400, panel: 'CBC' },
  neutrophils: { display: 'Neutrophils', unit: '%', low: 40, high: 75, panel: 'CBC' },
  sodium: { display: 'Sodium', unit: 'mmol/L', low: 135, high: 145, panel: 'Basic metabolic panel' },
  potassium: { display: 'Potassium', unit: 'mmol/L', low: 3.5, high: 5.1, panel: 'Basic metabolic panel' },
  chloride: { display: 'Chloride', unit: 'mmol/L', low: 98, high: 107, panel: 'Basic metabolic panel' },
  co2: { display: 'CO2', unit: 'mmol/L', low: 22, high: 29, panel: 'Basic metabolic panel' },
  bun: { display: 'BUN', unit: 'mg/dL', low: 7, high: 20, panel: 'Basic metabolic panel' },
  creatinine: { display: 'Creatinine', unit: 'mg/dL', low: 0.6, high: 1.3, panel: 'Basic metabolic panel' },
  glucose: { display: 'Glucose', unit: 'mg/dL', low: 70, high: 140, panel: 'Basic metabolic panel' },
  calcium: { display: 'Calcium', unit: 'mg/dL', low: 8.5, high: 10.5, panel: 'Basic metabolic panel' },
  egfr: { display: 'eGFR', unit: 'mL/min/1.73m²', low: 60, high: 120, panel: 'Basic metabolic panel' },
  pt: { display: 'Prothrombin time', unit: 'sec', low: 11, high: 13.5, panel: 'Coagulation' },
  inr: { display: 'INR', unit: '', low: 0.9, high: 1.1, panel: 'Coagulation' },
  hba1c: { display: 'Hemoglobin A1c', unit: '%', low: 4, high: 5.6, panel: 'Hemoglobin A1c' },
  'poc-glucose': { display: 'POC glucose', unit: 'mg/dL', low: 70, high: 180, panel: 'Point of care glucose' },
  magnesium: { display: 'Magnesium', unit: 'mg/dL', low: 1.7, high: 2.4, panel: 'Magnesium' },
  lactate: { display: 'Lactate', unit: 'mmol/L', low: 0.5, high: 2, panel: 'Lactate' },
  crp: { display: 'C-reactive protein', unit: 'mg/L', low: 0, high: 10, panel: 'Inflammatory markers' },
  esr: { display: 'ESR', unit: 'mm/hr', low: 0, high: 20, panel: 'Inflammatory markers' },
  'vanc-trough': { display: 'Vancomycin trough', unit: 'mcg/mL', low: 10, high: 20, panel: 'Vancomycin level' },
  ck: { display: 'Creatine kinase', unit: 'U/L', low: 39, high: 308, panel: 'Creatine kinase' },
  tsh: { display: 'TSH', unit: 'mIU/L', low: 0.4, high: 4.5, panel: 'TSH' },
  'vitamin-d': { display: 'Vitamin D, 25-hydroxy', unit: 'ng/mL', low: 30, high: 100, panel: 'Vitamin D' },
  albumin: { display: 'Albumin', unit: 'g/dL', low: 3.5, high: 5, panel: 'Albumin' },
};

// Lab results collected together, by code
export function labs(time: string, values: Record<string, number>, performerId: string, next: (prefix: string) => string): Own<Observation>[] {
  return Object.entries(values).map(([code, value]) => {
    const info = labCodes[code];
    if (!info) throw new Error(`Unknown lab code ${code}`);
    return { id: next('obs'), category: 'laboratory' as const, panel: info.panel, code: { code, display: info.display }, value, unit: info.unit, referenceRange: { low: info.low, high: info.high }, effectiveAt: t(time), performerId };
  });
}

// Point-of-care glucose checks: [time, value]
export const pocGlucose = (rows: [string, number][], who: Charter, next: (prefix: string) => string) => rows.flatMap(([time, value]) => labs(time, { 'poc-glucose': value }, who(t(time)), next));

// A scheduled medication given at the same clock times every day from `from` through `to`.
// `exceptions` changes single doses by their "MM/DD HH:MM" time: held, refused, given late, or a different dose.
export function scheduled(medicationId: string, dose: string, times: string[], from: string, to: string, who: Charter, next: (prefix: string) => string,
  exceptions: Record<string, { status?: Administration['status']; late?: number; comment?: string; dose?: string }> = {}): TimelineAdministration[] {
  const start = t(from);
  const end = t(to);
  const doses: TimelineAdministration[] = [];
  for (let day = `${start.slice(0, 10)}T00:00:00`; day <= end; day = addMinutes(day, 24 * 60)) {
    for (const time of times) {
      const scheduledAt = `${day.slice(0, 10)}T${time}:00`;
      if (scheduledAt < start || scheduledAt > end) continue;
      const key = `${scheduledAt.slice(5, 7)}/${scheduledAt.slice(8, 10)} ${time}`;
      const change = exceptions[key] ?? {};
      const status = change.status ?? 'given';
      const givenAt = addMinutes(scheduledAt, change.late ?? 0);
      doses.push({ id: next('mar'), medicationId, scheduledAt, status, dose: change.dose ?? dose, administeredAt: givenAt, performerId: who(givenAt), comment: change.comment ?? '' });
    }
  }
  return doses;
}

// One-off administrations: [time, dose, comment?, status?]
export const given = (medicationId: string, rows: [string, string, string?, Administration['status']?][], who: Charter, next: (prefix: string) => string): TimelineAdministration[] =>
  rows.map(([time, dose, comment = '', status = 'given']) => ({ id: next('mar'), medicationId, scheduledAt: t(time), status, dose, administeredAt: t(time), performerId: who(t(time)), comment }));

// Intake and output entries at one time: { PO: 240, Urine: 300 }. Types listed in `outputs` count as output.
const outputs = new Set(['Urine', 'Emesis', 'Stool', 'Estimated blood loss', 'Wound drainage']);
export function io(time: string, entries: Record<string, number>, who: Charter, next: (prefix: string) => string): Own<IntakeOutput>[] {
  return Object.entries(entries).map(([type, volumeMl]) => ({ id: next('io'), direction: outputs.has(type) ? 'output' as const : 'intake' as const, type, volumeMl, recordedAt: t(time), performerId: who(t(time)) }));
}

// Flowsheet documentation at one time. A finding starting with "!" is an exception to WDL.
export function assess(time: string, groups: Record<string, string>, who: Charter, next: (prefix: string) => string): Own<Assessment>[] {
  return Object.entries(groups).map(([group, finding]) => ({
    id: next('asm'), group, finding: finding.replace(/^!/, ''), abnormal: finding.startsWith('!'), recordedAt: t(time), performerId: who(t(time)),
  }));
}
