// Shapes the sidebar server sends to the sidebar web app. The EHR never reads these.
import { z } from 'zod';
import { uiComponentSchema } from '@app/sidebar-catalog';
import { nurseContextSchema } from './index';

// Placeholder stages; the real discharge workflow model comes later.
export const dischargeStageSchema = z.enum(['admitted', 'treating', 'planning', 'ready', 'discharged']);

export const stageAssessmentSchema = z.object({
  stage: dischargeStageSchema,
  confidence: z.number().min(0).max(1),
  rationale: z.string(),
  indicators: z.array(z.object({ id: z.string(), label: z.string(), met: z.boolean(), evidence: z.string() })),
});

// One pipeline step of a view request, sent only when SIDEBAR_SERVER_DEBUG=true.
export const debugStepSchema = z.object({
  task: z.string(),
  model: z.string(),
  cached: z.boolean(),
  ms: z.number(),
  inputTokens: z.number().optional(),
  outputTokens: z.number().optional(),
  system: z.string().optional(),
  prompt: z.string().optional(),
  output: z.unknown().optional(),
  rawText: z.string().optional(),
  error: z.string().optional(),
});

// A live progress line for the sidebar's debug panel, streamed while a request runs. A "start" event
// stays running until a "done" or "error" event with the same step arrives.
export const debugEventSchema = z.object({
  at: z.string(),
  source: z.enum(['sidebar', 'server']),
  patientId: z.string().optional(),
  kind: z.enum(['info', 'start', 'done', 'error']),
  step: z.string().optional(),
  message: z.string(),
});

// A chart record a component cites, and where it lives in the EHR so the sidebar can link to it.
export const chartSourceSchema = z.object({
  label: z.string(),
  location: nurseContextSchema,
});

// The component catalog lives in sidebar/catalog.
export const sidebarViewSchema = z.object({
  patientId: z.string(),
  context: nurseContextSchema,
  stage: stageAssessmentSchema,
  components: z.array(uiComponentSchema),
  // Every record id the components cite, resolved. Citations that matched no record were removed.
  sources: z.record(chartSourceSchema),
  generatedAt: z.string(),
  debug: z.array(debugStepSchema).optional(),
});

export const sidebarErrorSchema = z.object({ error: z.string(), debug: z.array(debugStepSchema).optional() });

export type DischargeStage = z.infer<typeof dischargeStageSchema>;
export type StageAssessment = z.infer<typeof stageAssessmentSchema>;
export type DebugStep = z.infer<typeof debugStepSchema>;
export type DebugEvent = z.infer<typeof debugEventSchema>;
export type ChartSource = z.infer<typeof chartSourceSchema>;
export type SidebarView = z.infer<typeof sidebarViewSchema>;
