import { z } from 'zod';
import type { NurseContext } from '@app/contracts';
import { uiComponentSchema, type StageAssessment, type UiComponent } from '@app/contracts/sidebar';
import type { ModelClient } from './model';
import type { PatientSnapshot } from './snapshot';

const composeSchema = z.object({ components: z.array(uiComponentSchema) });

// Picks and fills sidebar components for what the nurse is doing right now.
export async function composeView(model: ModelClient, snapshot: PatientSnapshot, stage: StageAssessment, context: NurseContext): Promise<UiComponent[]> {
  const result = await model.generateObject({
    task: 'compose-view',
    system: [
      'You build a nurse-facing sidebar for an inpatient EHR.',
      'Pick components from the catalog and fill them with facts from the chart snapshot that help with the activity the nurse has open, given the discharge stage.',
      'Only use facts present in the snapshot. Answer with JSON matching the schema.',
    ].join(' '),
    prompt: JSON.stringify({ catalog: uiComponentSchema.options.map((option) => option.shape.type.value), context, stage, snapshot }),
    schema: composeSchema,
    fallback: () => ({ components: fallbackComponents(stage, context) }),
  });
  return composeSchema.parse(result).components;
}

function fallbackComponents(stage: StageAssessment, context: NurseContext): UiComponent[] {
  return [
    { type: 'note', title: `Discharge stage: ${stage.stage}`, body: stage.rationale, tone: stage.indicators.every((item) => item.met) ? 'info' : 'warning' },
    { type: 'fields', title: 'Discharge indicators', items: stage.indicators.map((item) => ({ label: `${item.met ? '✓' : '○'} ${item.label}`, value: item.evidence })) },
    { type: 'fields', title: 'Current activity', items: [{ label: 'Activity', value: context.activity }, ...(context.subtab ? [{ label: 'Sub-tab', value: context.subtab }] : [])] },
  ];
}
