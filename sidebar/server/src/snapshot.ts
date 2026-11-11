import type { PatientChart, Practitioner } from '@app/contracts';

// A compact view of the chart: small enough to put in a prompt, and the shared input
// for every pipeline step's prompt and fallback. "detail" holds the fuller records the sidebar
// modules are built from; the discharge-stage prompt leaves it out.
export type PatientSnapshot = ReturnType<typeof toSnapshot>;
type Observation = PatientChart['observations'][number];

const noteLength = 400;

export function toSnapshot(chart: PatientChart, practitioners: Practitioner[]) {
  const names = new Map(practitioners.map((item) => [item.id, item.name]));
  const { patient, encounter } = chart;
  const latestVitals = new Map<string, PatientChart['observations'][number]>();
  for (const item of chart.observations) {
    if (item.category !== 'vital-signs') continue;
    const current = latestVitals.get(item.code.code);
    if (!current || item.effectiveAt > current.effectiveAt) latestVitals.set(item.code.code, item);
  }
  const outOfRange = (item: Observation) => item.value < item.referenceRange.low || item.value > item.referenceRange.high;
  // The latest charted time stands in for "now" so the demo data reads the same on any day.
  const asOf = latestTimestamp(chart);
  const medications = new Map(chart.medications.map((item) => [item.id, item]));
  const roles = new Map(practitioners.map((item) => [item.id, item.role]));
  // Chart times have no zone, so do the math in UTC and write it back the same way
  const dayBefore = asOf ? new Date(Date.parse(`${asOf}Z`) - 24 * 36e5).toISOString().slice(0, 19) : '';
  const recentIo = chart.intakeOutput.filter((item) => item.recordedAt >= dayBefore);
  const latestAssessments = new Map<string, PatientChart['assessments'][number]>();
  for (const item of chart.assessments) {
    const current = latestAssessments.get(item.group);
    if (!current || item.recordedAt > current.recordedAt) latestAssessments.set(item.group, item);
  }
  return {
    asOf,
    patient: {
      id: patient.id,
      name: `${patient.name.given} ${patient.name.family}`,
      birthDate: patient.birthDate,
      sex: patient.sex,
      allergies: patient.allergies,
      codeStatus: patient.codeStatus,
      location: patient.profile.location,
      isolation: patient.profile.isolation,
      expectedDischarge: patient.profile.expectedDischarge,
      gmlos: patient.profile.gmlos,
    },
    encounter: encounter && {
      id: encounter.id,
      status: encounter.status,
      reason: encounter.reason,
      startedAt: encounter.startedAt,
      endedAt: encounter.endedAt,
      // Precomputed so neither the rules nor a small model has to do date math
      hoursSinceAdmission: Math.round((new Date(asOf).getTime() - new Date(encounter.startedAt).getTime()) / 36e5),
    },
    // Each record keeps its chart id so the model can cite it (see sources.ts)
    conditions: chart.conditions.filter((item) => item.status === 'active').map((item) => ({ id: item.id, display: item.display, principal: item.principal, notedAt: item.notedAt })),
    latestVitals: [...latestVitals.values()].map((item) => ({ id: item.id, display: item.code.display, value: item.value, unit: item.unit, abnormal: outOfRange(item), at: item.effectiveAt })),
    abnormalLabs: chart.observations.filter((item) => item.category === 'laboratory' && outOfRange(item)).map((item) => ({ id: item.id, display: item.code.display, value: item.value, unit: item.unit, at: item.effectiveAt })),
    activeMedications: chart.medications.filter((item) => item.status === 'active').map((item) => ({ id: item.id, display: item.display, dose: item.dose, route: item.route, frequency: item.frequency, kind: item.kind })),
    openOrders: chart.orders.filter((item) => ['active', 'pended', 'signed-held'].includes(item.status)).map((item) => ({ id: item.id, display: item.display, category: item.category, status: item.status, priority: item.priority })),
    tasks: chart.tasks.map((item) => ({ id: item.id, label: item.label, completed: item.completed })),
    recentNotes: [...chart.notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3).map((item) => ({ id: item.id, type: item.type, author: names.get(item.authorId) ?? item.authorId, createdAt: item.createdAt, text: item.text.slice(0, noteLength) })),
    detail: {
      // "Since yesterday": anything charted after this counts as new (24 hours before "now")
      since: dayBefore,
      // Every medication, with when it started and stopped, for medication changes
      medications: chart.medications.map((item) => ({ id: item.id, display: item.display, dose: item.dose, route: item.route, frequency: item.frequency, kind: item.kind, status: item.status, startedAt: item.startedAt, endedAt: item.endedAt, comment: item.comment })),
      // Every order with its time, for what changed and discharge prescriptions
      orders: chart.orders.map((item) => ({ id: item.id, display: item.display, detail: item.detail, category: item.category, status: item.status, orderedAt: item.orderedAt, endedAt: item.endedAt })),
      // Imaging, micro, pathology and other reports, newest first
      reports: [...chart.reports].sort((a, b) => b.performedAt.localeCompare(a.performedAt)).map((item) => ({ id: item.id, display: item.display, category: item.category as string, status: item.status as string, performedAt: item.performedAt, impression: item.impression, abnormal: item.measurements.some((measurement) => measurement.abnormal) })),
      // Family to call and who is taking the patient home
      contacts: patient.demographics.emergencyContacts,
      completedTasks: chart.tasks.flatMap((item) => (item.completedAt ? [{ id: item.id, label: item.label, completedAt: item.completedAt }] : [])),
      vitalHistory: history(chart.observations.filter((item) => item.category === 'vital-signs')),
      labHistory: history(chart.observations.filter((item) => item.category === 'laboratory')),
      // "overdue" is worked out here so no later step has to compare times
      administrations: [...chart.administrations].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)).map((item) => {
        const medication = medications.get(item.medicationId);
        return { id: item.id, medicationId: item.medicationId, medication: medication?.display ?? item.medicationId, kind: medication?.kind ?? 'scheduled', dose: item.dose, status: item.status, scheduledAt: item.scheduledAt, administeredAt: item.administeredAt, overdue: item.status === 'due' && item.scheduledAt < asOf };
      }),
      prnMedications: chart.medications.filter((item) => item.kind === 'prn' && item.status === 'active').map((item) => ({ id: item.id, display: item.display, dose: item.dose, frequency: item.frequency, indication: item.indication })),
      homeMedications: chart.medications.filter((item) => item.kind === 'home').map((item) => ({ id: item.id, display: item.display, dose: item.dose, frequency: item.frequency, status: item.status })),
      // Totals over the 24 hours before "now"
      intakeOutput: {
        intakeMl: recentIo.filter((item) => item.direction === 'intake').reduce((sum, item) => sum + item.volumeMl, 0),
        outputMl: recentIo.filter((item) => item.direction === 'output').reduce((sum, item) => sum + item.volumeMl, 0),
        intakeIds: recentIo.filter((item) => item.direction === 'intake').map((item) => item.id),
        outputIds: recentIo.filter((item) => item.direction === 'output').map((item) => item.id),
      },
      latestAssessments: [...latestAssessments.values()].map((item) => ({ id: item.id, group: item.group, finding: item.finding, abnormal: item.abnormal, at: item.recordedAt })),
      lines: chart.ldas.filter((item) => !item.removedAt).map((item) => ({ id: item.id, type: item.type, site: item.site, detail: item.detail, placedAt: item.placedAt, lastFinding: item.assessments.at(-1)?.finding ?? null })),
      careTeam: chart.assignments.filter((item) => !item.endedAt).map((item) => ({ id: item.id, name: names.get(item.practitionerId) ?? item.practitionerId, role: roles.get(item.practitionerId) ?? 'nurse' })),
      openWorklist: chart.worklist.filter((item) => !item.completedAt).map((item) => ({ id: item.id, kind: item.kind, label: item.label, dueAt: item.dueAt, overdue: Boolean(item.dueAt && item.dueAt < asOf) })),
      pendingResults: [
        ...chart.orders.filter((item) => ['Labs', 'Imaging', 'Cardiology'].includes(item.category) && item.status === 'active').map((item) => ({ id: item.id, display: item.display, status: 'ordered', category: item.category })),
        ...chart.reports.filter((item) => item.status !== 'final').map((item) => ({ id: item.id, display: item.display, status: item.status as string, category: item.category as string })),
      ],
      // Booked visits, oldest first, for the appointments calendar
      appointments: chart.encounters.filter((item) => item.status === 'planned').sort((a, b) => a.startedAt.localeCompare(b.startedAt)).map((item) => ({ id: item.id, department: item.department, reason: item.reason, provider: names.get(item.providerId) ?? item.providerId, at: item.startedAt })),
      // Booked visits plus referral and equipment orders: what has to be lined up before the patient leaves
      followUps: [
        ...chart.encounters.filter((item) => item.status === 'planned').map((item) => ({ id: item.id, label: `${item.department} visit`, detail: `Booked ${item.startedAt.slice(5, 10).replace('-', '/')} ${item.startedAt.slice(11, 16)} · ${item.reason}`, done: true })),
        ...chart.orders.filter((item) => ['Referrals', 'Equipment'].includes(item.category) && item.status !== 'discontinued').map((item) => ({ id: item.id, label: item.display, detail: item.status === 'pended' ? `Pended · ${item.detail}` : item.detail, done: item.status === 'completed' })),
      ],
      // Teaching documented for the patient and family, newest first; "abnormal" means not yet mastered
      education: chart.assessments.filter((item) => item.group === 'Education').sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)).map((item) => ({ id: item.id, at: item.recordedAt, finding: item.finding, open: item.abnormal })),
      // Whole notes, newest first, for the note highlights module
      notes: [...chart.notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((item) => ({ id: item.id, type: item.type, author: names.get(item.authorId) ?? item.authorId, role: roles.get(item.authorId) ?? 'other', service: item.service, createdAt: item.createdAt, status: item.status, text: item.text })),
    },
  };
}

// JSON for a prompt without null or empty-string fields: a missing field reads the same to the model
// (no "endedAt" is still running) and every one left out is input tokens saved on each call
export const promptJson = (value: unknown) => JSON.stringify(value, (_key, entry) => (entry === null || entry === '' ? undefined : entry));

// The chart as the compose model reads it: every record keeps its id so the model can cite it, but
// long histories are cut to what's recent. Notes go in full for each author's newest note and
// anything from the last 48 hours; older ones are listed by type, author and time.
export function chartForPrompt(snapshot: PatientSnapshot) {
  const { detail } = snapshot;
  const recent = 8;
  const twoDays = snapshot.asOf ? new Date(Date.parse(`${snapshot.asOf}Z`) - 48 * 36e5).toISOString().slice(0, 19) : '';
  const series = (history: PatientSnapshot['detail']['labHistory']) => history.map(({ display, unit, low, high, points }) => ({ display, unit, normal: `${low}–${high}`, points: points.slice(-recent).map(({ id, at, value }) => ({ id, at, value })) }));
  const newestByAuthor = new Set<string>();
  const authors = new Set<string>();
  for (const note of detail.notes) {
    if (authors.has(note.author)) continue;
    authors.add(note.author);
    newestByAuthor.add(note.id);
  }
  return {
    now: snapshot.asOf,
    // Anything charted after this is "since yesterday"
    since: detail.since,
    patient: { ...snapshot.patient, contacts: detail.contacts },
    encounter: snapshot.encounter,
    problems: snapshot.conditions,
    latestVitals: snapshot.latestVitals,
    vitalHistory: series(detail.vitalHistory),
    labHistory: series(detail.labHistory),
    reports: detail.reports.map((item) => ({ ...item, impression: item.impression.slice(0, 300) })),
    medications: detail.medications,
    dosesDue: detail.administrations.filter((item) => item.status === 'due').map(({ id, medication, dose, scheduledAt, overdue }) => ({ id, medication, dose, scheduledAt, overdue })),
    recentDoses: detail.administrations.filter((item) => item.administeredAt).slice(-recent).map(({ id, medication, dose, status, administeredAt }) => ({ id, medication, dose, status, administeredAt })),
    orders: detail.orders.filter((item) => ['active', 'pended', 'signed-held'].includes(item.status) || item.orderedAt >= twoDays || (item.endedAt && item.endedAt >= twoDays)),
    intakeOutput24h: { intakeMl: detail.intakeOutput.intakeMl, outputMl: detail.intakeOutput.outputMl },
    latestAssessments: detail.latestAssessments,
    lines: detail.lines,
    careTeam: detail.careTeam,
    openWorklist: detail.openWorklist,
    dischargeChecklist: snapshot.tasks.map((task) => ({ ...task, completedAt: detail.completedTasks.find((item) => item.id === task.id)?.completedAt ?? null })),
    // Counted here so no model has to count
    dischargeChecklistSummary: { done: snapshot.tasks.filter((task) => task.completed).length, total: snapshot.tasks.length, open: snapshot.tasks.filter((task) => !task.completed).map((task) => task.label) },
    followUpsAndServices: detail.followUps,
    appointments: detail.appointments,
    teaching: detail.education.slice(0, 8),
    notes: detail.notes.map(({ id, type, author, role, createdAt, text }) => (newestByAuthor.has(id) || createdAt >= twoDays ? { id, type, author, role, createdAt, text } : { id, type, author, role, createdAt })),
  };
}

// One series per code, oldest point first
function history(observations: Observation[]) {
  const series = new Map<string, { code: string; display: string; unit: string; low: number; high: number; points: { id: string; at: string; value: number }[] }>();
  for (const item of [...observations].sort((a, b) => a.effectiveAt.localeCompare(b.effectiveAt))) {
    const entry = series.get(item.code.code) ?? { code: item.code.code, display: item.code.display, unit: item.unit, low: item.referenceRange.low, high: item.referenceRange.high, points: [] };
    entry.points.push({ id: item.id, at: item.effectiveAt, value: item.value });
    series.set(item.code.code, entry);
  }
  return [...series.values()];
}

function latestTimestamp(chart: PatientChart) {
  const times = [
    ...chart.observations.map((item) => item.effectiveAt),
    ...chart.administrations.flatMap((item) => (item.administeredAt ? [item.administeredAt] : [])),
    ...chart.notes.map((item) => item.createdAt),
    ...chart.tasks.flatMap((item) => (item.completedAt ? [item.completedAt] : [])),
  ];
  return times.reduce((latest, time) => (time > latest ? time : latest), chart.encounter?.startedAt ?? '');
}
