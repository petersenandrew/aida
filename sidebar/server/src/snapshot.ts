import type { PatientChart, Practitioner } from '@app/contracts';

// A compact view of the chart: small enough to put in a prompt, and the shared input
// for every pipeline step's prompt and fallback.
export type PatientSnapshot = ReturnType<typeof toSnapshot>;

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
  const outOfRange = (item: PatientChart['observations'][number]) => item.value < item.referenceRange.low || item.value > item.referenceRange.high;
  // The latest charted time stands in for "now" so the demo data reads the same on any day.
  const asOf = latestTimestamp(chart);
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
    conditions: chart.conditions.filter((item) => item.status === 'active').map((item) => ({ id: item.id, display: item.display, principal: item.principal })),
    latestVitals: [...latestVitals.values()].map((item) => ({ id: item.id, display: item.code.display, value: item.value, unit: item.unit, abnormal: outOfRange(item), at: item.effectiveAt })),
    abnormalLabs: chart.observations.filter((item) => item.category === 'laboratory' && outOfRange(item)).map((item) => ({ id: item.id, display: item.code.display, value: item.value, unit: item.unit, at: item.effectiveAt })),
    activeMedications: chart.medications.filter((item) => item.status === 'active').map((item) => ({ id: item.id, display: item.display, dose: item.dose, route: item.route, frequency: item.frequency, kind: item.kind })),
    openOrders: chart.orders.filter((item) => ['active', 'pended', 'signed-held'].includes(item.status)).map((item) => ({ id: item.id, display: item.display, category: item.category, status: item.status, priority: item.priority })),
    tasks: chart.tasks.map((item) => ({ id: item.id, label: item.label, completed: item.completed })),
    recentNotes: [...chart.notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3).map((item) => ({ id: item.id, type: item.type, author: names.get(item.authorId) ?? item.authorId, createdAt: item.createdAt, text: item.text.slice(0, noteLength) })),
  };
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
