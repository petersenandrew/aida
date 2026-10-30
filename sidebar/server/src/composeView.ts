import { z } from 'zod';
import type { NurseContext } from '@app/contracts';
import type { DischargeStage, StageAssessment } from '@app/contracts/sidebar';
import { uiComponentSchema, type UiComponent } from '@app/sidebar-catalog';
import type { ModelClient } from './model';
import type { PatientSnapshot } from './snapshot';

const composeSchema = z.object({ components: z.array(uiComponentSchema) });

// What the nurse most needs at each stage, so the view shifts as the patient moves toward discharge.
const stageFocus: Record<DischargeStage, string> = {
  admitted: 'Admission safety and workup: out-of-range vitals and labs, running infusions and IV medications, allergies, code status, isolation, and results still pending.',
  treating: 'Response to treatment: vital and lab trends, active medications, open orders.',
  planning: 'Discharge preparation alongside ongoing care: open checklist items, the expected discharge date, teaching and follow-up still needed.',
  ready: 'Getting the patient out the door: the remaining checklist items, held discharge orders and prescriptions, follow-up appointments.',
  discharged: 'A short summary of the stay.',
};

// Picks and fills sidebar components for what the nurse is doing right now.
export async function composeView(model: ModelClient, snapshot: PatientSnapshot, stage: StageAssessment, context: NurseContext): Promise<UiComponent[]> {
  const { object: result } = await model.generateObject({
    task: 'compose-view',
    system: [
      'You build a nurse-facing sidebar for an inpatient EHR.',
      'Pick 2 to 5 components from the catalog, most important first, and fill them with facts from the chart snapshot.',
      'Follow the focus for the patient\'s discharge stage, and favor facts that help with the activity the nurse has open.',
      'Only use facts present in the snapshot. Answer with JSON matching the schema.',
    ].join(' '),
    prompt: JSON.stringify({ catalog: uiComponentSchema.options.map((option) => option.shape.type.value), focus: stageFocus[stage.stage], context, stage, snapshot }),
    schema: composeSchema,
    fallback: () => ({ components: fallbackComponents(snapshot, stage, context) }),
  });
  return composeSchema.parse(result).components;
}

const keyVitals = ['Heart rate', 'Systolic BP', 'Respiratory rate', 'SpO2'];

function fallbackComponents(snapshot: PatientSnapshot, stage: StageAssessment, context: NurseContext): UiComponent[] {
  const early = stage.stage === 'admitted' || stage.stage === 'treating';
  const vitals = snapshot.latestVitals.filter((item) => keyVitals.includes(item.display));
  const alerts = [
    ...vitals.filter((item) => item.abnormal).map((item) => ({ text: `${item.display} ${item.value} ${item.unit}`, severity: 'high' as const })),
    ...snapshot.activeMedications.filter((item) => item.kind === 'continuous').map((item) => ({ text: `Running: ${item.display} ${item.dose}`, severity: 'medium' as const })),
    ...snapshot.patient.allergies.filter((item) => !/no known/i.test(item)).map((item) => ({ text: `Allergy: ${item}`, severity: 'medium' as const })),
  ];
  const stageComponents: UiComponent[] = early
    ? [
      ...(alerts.length ? [{ type: 'alerts' as const, title: 'Watch', items: alerts }] : []),
      { type: 'metrics', title: 'Latest vitals', items: vitals.map((item) => ({ label: item.display, value: `${item.value} ${item.unit}`, abnormal: item.abnormal })) },
    ]
    : [
      // Open items first, since they're what stands between the patient and discharge
      { type: 'checklist', title: 'Discharge checklist', items: [...snapshot.tasks].sort((a, b) => Number(a.completed) - Number(b.completed)).map((item) => ({ label: item.label, done: item.completed })) },
      { type: 'fields', title: 'Held for discharge', items: snapshot.openOrders.filter((item) => item.status === 'signed-held').map((item) => ({ label: item.category, value: item.display })) },
    ];
  return [
    { type: 'note', title: `Discharge stage: ${stage.stage}`, body: stage.rationale, tone: early && vitals.some((item) => item.abnormal) ? 'warning' : 'info' },
    ...stageComponents,
    { type: 'fields', title: 'Current activity', items: [{ label: 'Activity', value: context.activity }, ...(context.subtab ? [{ label: 'Sub-tab', value: context.subtab }] : [])] },
  ];
}
