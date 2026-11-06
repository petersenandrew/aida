// Shapes the sidebar server sends to the sidebar web app. The EHR never reads these.
import { z } from 'zod';
import { uiComponentSchema } from '@app/sidebar-catalog';
import { nurseContextSchema } from './index';

// Where an inpatient is in the discharge workflow, from arrival on the unit to leaving
export const dischargeStageSchema = z.enum(['admission', 'treatment', 'planning', 'discharge']);
export const dischargeStageLabels: Record<z.infer<typeof dischargeStageSchema>, string> = {
  admission: 'Admission',
  treatment: 'Treatment underway',
  planning: 'Discharge planning',
  discharge: 'Discharge day',
};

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
  // Selects the record itself where the EHR supports it (see openSourceMessageSchema)
  recordId: z.string().optional(),
});

// What the sidebar asks for: the nurse's tab, and the modules removed from it
export const viewRequestSchema = z.object({
  context: nurseContextSchema,
  hidden: z.array(z.string()).default([]),
});

// A module the sidebar can add: its id, name, whether it's about the page the nurse has open, and
// the tab it mainly belongs to (null for modules about whatever page is open)
export const moduleInfoSchema = z.object({ id: z.string(), title: z.string(), primary: z.boolean(), home: z.string().nullable() });

// The component catalog lives in sidebar/catalog.
export const sidebarViewSchema = z.object({
  patientId: z.string(),
  context: nurseContextSchema,
  stage: stageAssessmentSchema,
  components: z.array(uiComponentSchema),
  // Every record id the components cite, resolved. Citations that matched no record were removed.
  sources: z.record(chartSourceSchema),
  // Changes whenever the chart does, so the sidebar knows when pinned modules need new content
  chartVersion: z.string(),
  // Modules with something to show for this patient, primary ones first
  availableModules: z.array(moduleInfoSchema),
  generatedAt: z.string(),
  debug: z.array(debugStepSchema).optional(),
});

// One module on its own, for adding a module or refreshing a pinned one. component is null when the
// module has nothing to show for this patient.
export const moduleResponseSchema = z.object({
  patientId: z.string(),
  module: z.string(),
  component: uiComponentSchema.nullable(),
  sources: z.record(chartSourceSchema),
  chartVersion: z.string(),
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
export type ViewRequest = z.infer<typeof viewRequestSchema>;
export type ModuleInfo = z.infer<typeof moduleInfoSchema>;
export type ModuleResponse = z.infer<typeof moduleResponseSchema>;
