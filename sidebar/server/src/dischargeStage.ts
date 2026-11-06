import { z } from 'zod';
import { stageAssessmentSchema, type DischargeStage, type StageAssessment } from '@app/contracts/sidebar';
import type { ModelClient } from './model';
import type { PatientSnapshot } from './snapshot';

type Indicator = {
  id: string;
  label: string;
  check: (snapshot: PatientSnapshot) => { met: boolean; evidence: string };
};

// What each stage means, sent to the model so it classifies against fixed definitions.
export const stageDefinitions: Record<DischargeStage, string> = {
  admitted: 'First day of the stay: initial workup and stabilization, results and admission tasks pending, discharge not yet in view.',
  treating: 'Past the first day and under active treatment; discharge not yet being prepared.',
  planning: 'Discharge is being prepared: the expected date is near or discharge orders are in, but several checklist items remain.',
  ready: 'Discharge order is in and the checklist is done, or only the final bedside steps remain (such as reviewing the AVS or removing the IV).',
  discharged: 'The patient has left and the encounter is finished.',
};

// Rule-based checks, ordered from early-stay signals to discharge signals. Placeholder list; replace with the real one later.
export const dischargeIndicators: Indicator[] = [
  {
    id: 'recently-admitted',
    label: 'Admitted within the last 24 hours',
    check: ({ encounter }) => {
      if (!encounter) return { met: false, evidence: 'No current encounter' };
      return { met: encounter.hoursSinceAdmission < 24, evidence: `Admitted ${encounter.hoursSinceAdmission} h ago` };
    },
  },
  {
    id: 'vitals-stable',
    label: 'Latest vitals within normal range',
    check: ({ latestVitals }) => {
      const abnormal = latestVitals.filter((item) => item.abnormal);
      return { met: abnormal.length === 0, evidence: abnormal.length ? `Out of range: ${abnormal.map((item) => `${item.display} ${item.value} ${item.unit}`).join(', ')}` : 'All latest vitals in range' };
    },
  },
  {
    id: 'off-iv-therapy',
    label: 'No continuous infusions or IV medications',
    check: ({ activeMedications }) => {
      // As-needed IV orders (e.g. an antiemetic) don't keep a patient on IV therapy
      const iv = activeMedications.filter((item) => item.kind === 'continuous' || (item.kind !== 'prn' && /\bIV\b/.test(item.route)));
      return { met: iv.length === 0, evidence: iv.length ? `Still on: ${iv.map((item) => `${item.display} ${item.route}`).join(', ')}` : 'Oral and subcutaneous medications only' };
    },
  },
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
      const remaining = tasks.filter((item) => !item.completed);
      const evidence = `${tasks.length - remaining.length} of ${tasks.length} tasks complete${remaining.length ? `; remaining: ${remaining.map((item) => item.label).join(', ')}` : ''}`;
      return { met: tasks.length > 0 && remaining.length === 0, evidence };
    },
  },
];

// The model only judges the stage; the indicators are computed by the rules and attached afterward.
// Confidence is asked as a percent because small models write 95 even when told 0 to 1.
const judgementSchema = stageAssessmentSchema.pick({ stage: true }).extend({
  confidencePercent: z.number().int().min(0).max(100).describe('Whole number from 0 to 100.'),
  rationale: z.string().describe('One sentence, under 30 words, citing the deciding facts.'),
});

// Depends on the chart only, so callers can reuse the result while the nurse switches tabs.
export async function assessDischargeStage(model: ModelClient, snapshot: PatientSnapshot): Promise<StageAssessment> {
  // The full records stay out so the prompt fits a small model's context
  const { detail: _detail, ...compact } = snapshot;
  const indicators = dischargeIndicators.map((indicator) => ({ id: indicator.id, label: indicator.label, ...indicator.check(snapshot) }));
  // The rules' answer anchors the model, which small models need; the model's job is to catch what the rules miss
  const ruleBased = fallbackStage(snapshot, indicators);
  const { object: result } = await model.generateObject({
    task: 'discharge-stage',
    system: [
      'You estimate where an inpatient is in the discharge process from their chart.',
      'A rule-based estimate is included. Keep its stage unless the indicators or notes clearly point to another, such as a progress note saying the patient goes home today.',
      'Answer with JSON matching the schema.',
    ].join(' '),
    prompt: JSON.stringify({ stages: stageDefinitions, ruleBasedEstimate: { stage: ruleBased.stage, rationale: ruleBased.rationale }, indicators, snapshot: compact }),
    schema: judgementSchema,
    fallback: () => ({ stage: ruleBased.stage, confidencePercent: ruleBased.confidence * 100, rationale: ruleBased.rationale }),
  });
  return stageAssessmentSchema.parse({ stage: result.stage, confidence: result.confidencePercent / 100, rationale: result.rationale, indicators });
}

// With the discharge order in, this many open checklist items still counts as ready: they're
// usually the bedside steps done as the patient leaves, such as the AVS and IV removal.
const finalStepsLeft = 2;

function fallbackStage(snapshot: PatientSnapshot, indicators: StageAssessment['indicators']): StageAssessment {
  const met = (id: string) => indicators.some((item) => item.id === id && item.met);
  const remaining = snapshot.tasks.filter((item) => !item.completed).map((item) => item.label);
  const [stage, rationale]: [DischargeStage, string] =
    snapshot.encounter?.status === 'finished' ? ['discharged', 'Encounter is finished.']
    : met('discharge-order') && remaining.length <= finalStepsLeft
      ? ['ready', remaining.length ? `Discharge order is in; only final steps remain: ${remaining.join(', ')}.` : 'Discharge order is in and the checklist is complete.']
    : met('discharge-order') || met('expected-discharge-soon') ? ['planning', `Discharge is ordered or expected soon; ${remaining.length} checklist items remain.`]
    : met('recently-admitted') ? ['admitted', `Admitted within the last 24 hours${met('vitals-stable') ? '' : ' with vitals still out of range'}.`]
    : ['treating', 'No discharge indicators met yet.'];
  return { stage, confidence: 0.5, rationale, indicators };
}
