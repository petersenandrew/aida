import { z } from 'zod';
import { stageAssessmentSchema, type DischargeStage, type StageAssessment } from '@app/contracts/sidebar';
import type { ModelClient } from './model';
import { promptJson, type PatientSnapshot } from './snapshot';

type Indicator = {
  id: string;
  label: string;
  check: (snapshot: PatientSnapshot) => { met: boolean; evidence: string };
};

// What each stage means, sent to the model so it classifies against fixed definitions.
export const stageDefinitions: Record<DischargeStage, string> = {
  admitted: 'Admitted: initial workup and stabilization. Admission assessment and paperwork may still be open, first doses and workup under way, results pending.',
  treating: 'Treating: active treatment. Past the first day and responding to treatment; discharge preparation is not yet the principal workflow (no target discharge date or discharge checklist).',
  planning: 'Planning: discharge preparation alongside ongoing care, with documented preparation items remaining (a target discharge date or discharge checklist exists, no discharge order yet).',
  ready: 'Ready: the documented discharge workflow is near its final steps (the discharge order is signed). This is not a clinical judgement that discharge is safe.',
};

const dateIn = (text: string) => text.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
const dischargeOrder = (snapshot: PatientSnapshot) => snapshot.openOrders.find((item) => /discharge patient/i.test(item.display) && item.status === 'active');

// Rule-based checks, ordered from early-stay signals to discharge signals
export const dischargeIndicators: Indicator[] = [
  {
    id: 'admission-docs-open',
    label: 'Admission documentation still open',
    check: ({ detail }) => {
      const open = detail.openWorklist.filter((item) => item.kind === 'admission-documentation');
      return { met: open.length > 0, evidence: open.length ? open.map((item) => item.label).join('; ') : 'Admission documentation complete' };
    },
  },
  {
    id: 'first-day',
    label: 'Within 24 hours of admission',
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
    id: 'discharge-date-set',
    label: 'Target discharge date set',
    check: ({ patient }) => ({ met: Boolean(dateIn(patient.expectedDischarge)), evidence: patient.expectedDischarge || 'No expected discharge date' }),
  },
  {
    id: 'checklist-started',
    label: 'Discharge checklist started',
    check: ({ tasks }) => ({ met: tasks.length > 0, evidence: tasks.length ? `${tasks.length} discharge tasks on the checklist` : 'No discharge checklist yet' }),
  },
  {
    id: 'discharge-order',
    label: 'Discharge order signed',
    check: (snapshot) => {
      const order = dischargeOrder(snapshot);
      return { met: Boolean(order), evidence: order ? `${order.display} (${order.status})` : 'No discharge order' };
    },
  },
  {
    id: 'checklist-complete',
    label: 'Discharge checklist complete',
    check: ({ tasks }) => {
      const remaining = tasks.filter((item) => !item.completed);
      const evidence = tasks.length ? `${tasks.length - remaining.length} of ${tasks.length} tasks complete${remaining.length ? `; remaining: ${remaining.map((item) => item.label).join(', ')}` : ''}` : 'No discharge checklist yet';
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
const checkIndicators = (snapshot: PatientSnapshot) => dischargeIndicators.map((indicator) => ({ id: indicator.id, label: indicator.label, ...indicator.check(snapshot) }));

// The rules' stage, known at once, for work that can start before the model has judged it
export const ruleBasedStage = (snapshot: PatientSnapshot) => fallbackStage(snapshot, checkIndicators(snapshot));

export async function assessDischargeStage(model: ModelClient, snapshot: PatientSnapshot): Promise<StageAssessment> {
  // The full records stay out so the prompt fits a small model's context
  const { detail: _detail, ...compact } = snapshot;
  const indicators = checkIndicators(snapshot);
  // The rules' answer anchors the model, which small models need; the model's job is to catch what the rules miss
  const ruleBased = fallbackStage(snapshot, indicators);
  const { object: result } = await model.generateObject({
    task: 'discharge-stage',
    system: [
      'You estimate where an inpatient is in the discharge process from their chart.',
      'A rule-based estimate is included. Keep its stage unless direct chart evidence (the indicators or notes) supports another, such as a progress note saying the patient goes home today. Never infer readiness from a date or a checklist count alone.',
      'Answer with JSON matching the schema.',
    ].join(' '),
    prompt: promptJson({ stages: stageDefinitions, ruleBasedEstimate: { stage: ruleBased.stage, rationale: ruleBased.rationale }, indicators, snapshot: compact }),
    schema: judgementSchema,
    fallback: () => ({ stage: ruleBased.stage, confidencePercent: ruleBased.confidence * 100, rationale: ruleBased.rationale }),
  });
  return stageAssessmentSchema.parse({ stage: result.stage, confidence: result.confidencePercent / 100, rationale: result.rationale, indicators });
}

// The latest signal wins: a signed discharge order, then discharge planning, then first-day work
function fallbackStage(snapshot: PatientSnapshot, indicators: StageAssessment['indicators']): StageAssessment {
  const met = (id: string) => indicators.some((item) => item.id === id && item.met);
  const remaining = snapshot.tasks.filter((item) => !item.completed);
  const [stage, rationale]: [DischargeStage, string] =
    met('discharge-order') ? ['ready', `Discharge order is signed; ${remaining.length} of ${snapshot.tasks.length} checklist items still open.`]
    : met('checklist-started') || met('discharge-date-set') ? ['planning', `Discharge is being planned (${snapshot.patient.expectedDischarge}); ${remaining.length} checklist items open and no discharge order yet.`]
    : met('admission-docs-open') || met('first-day') ? ['admitted', `Admitted ${snapshot.encounter?.hoursSinceAdmission ?? '?'} h ago${met('admission-docs-open') ? ' with admission documentation still open' : ''}.`]
    : ['treating', 'Past the first day under active treatment; no target discharge date or discharge checklist yet.'];
  return { stage, confidence: 0.5, rationale, indicators };
}
