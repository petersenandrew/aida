// Shapes the sidebar server sends to the sidebar web app. The EHR never reads these.
import { z } from 'zod';
import { nurseContextSchema } from './index';

// Placeholder stages; the real discharge workflow model comes later.
export const dischargeStageSchema = z.enum(['admitted', 'treating', 'planning', 'ready', 'discharged']);

export const stageAssessmentSchema = z.object({
  stage: dischargeStageSchema,
  confidence: z.number().min(0).max(1),
  rationale: z.string(),
  indicators: z.array(z.object({ id: z.string(), label: z.string(), met: z.boolean(), evidence: z.string() })),
});

// The component catalog the model picks from. To add a component, add a member here and a
// renderer in sidebar/web/src/GeneratedView.tsx.
export const uiComponentSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('note'), title: z.string(), body: z.string(), tone: z.enum(['info', 'warning']) }),
  z.object({ type: z.literal('fields'), title: z.string(), items: z.array(z.object({ label: z.string(), value: z.string() })) }),
]);

export const sidebarViewSchema = z.object({
  patientId: z.string(),
  context: nurseContextSchema,
  stage: stageAssessmentSchema,
  components: z.array(uiComponentSchema),
  generatedAt: z.string(),
});

export type DischargeStage = z.infer<typeof dischargeStageSchema>;
export type StageAssessment = z.infer<typeof stageAssessmentSchema>;
export type UiComponent = z.infer<typeof uiComponentSchema>;
export type SidebarView = z.infer<typeof sidebarViewSchema>;
