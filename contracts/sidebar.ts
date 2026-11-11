// Shapes the sidebar server sends to the sidebar web app. The EHR never reads these.
import { z } from 'zod';
import { uiComponentSchema } from '@app/sidebar-catalog';
import { nurseContextSchema } from './index';

// Where an inpatient is in the discharge workflow, from arrival on the unit to leaving
export const dischargeStageSchema = z.enum(['admission', 'treatment', 'planning', 'discharge']);
export const dischargeStageLabels: Record<z.infer<typeof dischargeStageSchema>, string> = {
  admission: 'Newly admitted',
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
  // Input tokens read from the provider's prompt cache
  cachedInputTokens: z.number().optional(),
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

// A module the nurse keeps (locked, or pinned to a page): what the model is asked to regenerate
// from the current chart on every view, so it stays in place but stays current
export const moduleIntentSchema = z.object({ id: z.string(), title: z.string(), about: z.string() });

// What the sidebar asks for: the nurse's tab, the modules they removed from it, and the ones they keep on it
export const viewRequestSchema = z.object({
  context: nurseContextSchema,
  hidden: z.array(z.string()).default([]),
  kept: z.array(moduleIntentSchema).default([]),
  // The chart time the nurse had already seen when they opened this patient; facts charted after it
  // are marked new. Null the first time, so nothing is new until the chart changes.
  seenThrough: z.string().nullable().default(null),
});

// The nurse asking for one more module in their own words, e.g. "who is driving her home?"
export const moduleRequestSchema = z.object({ context: nurseContextSchema, request: z.string().min(1).max(300), seenThrough: z.string().nullable().default(null) });

// The component catalog lives in sidebar/catalog.
export const sidebarViewSchema = z.object({
  patientId: z.string(),
  // For the sidebar's patient header
  patient: z.object({ name: z.string(), mrn: z.string() }),
  context: nurseContextSchema,
  stage: stageAssessmentSchema,
  components: z.array(uiComponentSchema),
  // Every record id the components cite, resolved. Citations that matched no record were removed.
  sources: z.record(chartSourceSchema),
  // Changes whenever the chart does
  chartVersion: z.string(),
  // The latest time charted, which the sidebar keeps as what the nurse has seen
  asOf: z.string(),
  generatedAt: z.string(),
  debug: z.array(debugStepSchema).optional(),
});

// One module the nurse asked for. component is null when the chart has nothing for it.
export const moduleResponseSchema = z.object({
  patientId: z.string(),
  component: uiComponentSchema.nullable(),
  sources: z.record(chartSourceSchema),
  chartVersion: z.string(),
  generatedAt: z.string(),
  debug: z.array(debugStepSchema).optional(),
});

export const sidebarErrorSchema = z.object({ error: z.string(), debug: z.array(debugStepSchema).optional() });

// POST .../view?stream=1 answers with one JSON line per event: each module as soon as it's ready,
// then the finished view (which replaces them), or an error
export const viewStreamEventSchema = z.discriminatedUnion('event', [
  z.object({ event: z.literal('module'), component: uiComponentSchema, sources: z.record(chartSourceSchema) }),
  z.object({ event: z.literal('view'), view: sidebarViewSchema }),
  z.object({ event: z.literal('error'), error: z.string(), debug: z.array(debugStepSchema).optional() }),
]);

export type DischargeStage = z.infer<typeof dischargeStageSchema>;
export type StageAssessment = z.infer<typeof stageAssessmentSchema>;
export type DebugStep = z.infer<typeof debugStepSchema>;
export type DebugEvent = z.infer<typeof debugEventSchema>;
export type ChartSource = z.infer<typeof chartSourceSchema>;
export type SidebarView = z.infer<typeof sidebarViewSchema>;
export type ViewRequest = z.infer<typeof viewRequestSchema>;
export type ModuleIntent = z.infer<typeof moduleIntentSchema>;
export type ViewStreamEvent = z.infer<typeof viewStreamEventSchema>;
export type ModuleResponse = z.infer<typeof moduleResponseSchema>;
