import { dischargeStageSchema, stageAssessmentSchema, type DischargeStage, type StageAssessment } from '@app/contracts/sidebar';
import type { ModelClient } from './model';
import type { PatientSnapshot } from './snapshot';

type Indicator = {
  id: string;
  label: string;
  check: (snapshot: PatientSnapshot) => { met: boolean; evidence: string };
};

// Example indicators so the pipeline runs end to end. Replace with the real list later.
export const dischargeIndicators: Indicator[] = [
  {
    id: 'discharge-order',
    label: 'Discharge order entered',
    check: ({ openOrders }) => {
      const order = openOrders.find((item) => /discharge patient/i.test(item.display));
      return { met: Boolean(order), evidence: order ? `${order.display} (${order.status})` : 'No discharge order' };
    },
  },
  {
    id: 'expected-discharge-soon',
    label: 'Expected discharge within 24 hours',
    check: ({ patient, asOf }) => {
      const match = patient.expectedDischarge.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
      if (!match || !asOf) return { met: false, evidence: patient.expectedDischarge || 'No expected discharge date' };
      const expected = new Date(Number(match[3]), Number(match[1]) - 1, Number(match[2]));
      const hoursAway = (expected.getTime() - new Date(asOf).getTime()) / 36e5;
      return { met: hoursAway <= 24, evidence: patient.expectedDischarge };
    },
  },
  {
    id: 'checklist-complete',
    label: 'Discharge checklist complete',
    check: ({ tasks }) => {
      const done = tasks.filter((item) => item.completed).length;
      return { met: tasks.length > 0 && done === tasks.length, evidence: `${done} of ${tasks.length} tasks complete` };
    },
  },
];

// Depends on the chart only, so callers can reuse the result while the nurse switches tabs.
export async function assessDischargeStage(model: ModelClient, snapshot: PatientSnapshot): Promise<StageAssessment> {
  const indicators = dischargeIndicators.map((indicator) => ({ id: indicator.id, label: indicator.label, ...indicator.check(snapshot) }));
  const result = await model.generateObject({
    task: 'discharge-stage',
    system: 'You estimate where an inpatient is in the discharge process from their chart. Answer with JSON matching the schema.',
    prompt: JSON.stringify({ stages: dischargeStageSchema.options, indicators, snapshot }),
    schema: stageAssessmentSchema,
    fallback: () => fallbackStage(snapshot, indicators),
  });
  return stageAssessmentSchema.parse(result);
}

function fallbackStage(snapshot: PatientSnapshot, indicators: StageAssessment['indicators']): StageAssessment {
  const met = (id: string) => indicators.some((item) => item.id === id && item.met);
  const hoursAdmitted = snapshot.encounter && snapshot.asOf ? (new Date(snapshot.asOf).getTime() - new Date(snapshot.encounter.startedAt).getTime()) / 36e5 : 0;
  const [stage, rationale]: [DischargeStage, string] =
    snapshot.encounter?.status === 'finished' ? ['discharged', 'Encounter is finished.']
    : met('discharge-order') && met('checklist-complete') ? ['ready', 'Discharge order is in and the checklist is complete.']
    : met('discharge-order') || met('expected-discharge-soon') ? ['planning', 'Discharge is ordered or expected soon; checklist items remain.']
    : hoursAdmitted < 24 ? ['admitted', 'Admitted within the last 24 hours.']
    : ['treating', 'No discharge indicators met yet.'];
  return { stage, confidence: 0.5, rationale, indicators };
}
