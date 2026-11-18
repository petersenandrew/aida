// What the EHR page and the sidebar server send each other for the aida component
// (sidebar/component). The payload mirrors the component's data contract (data-contract.js).
import { z } from 'zod';
import { nurseContextSchema } from './index';

// Where an inpatient is in the discharge workflow, with the Rules' stage names. In order, one per
// stage dot in the sidebar header.
export const dischargeStageSchema = z.enum(['admitted', 'treating', 'planning', 'ready']);
export const dischargeStages = dischargeStageSchema.options;
export const dischargeStageLabels: Record<z.infer<typeof dischargeStageSchema>, string> = {
  admitted: 'Admitted',
  treating: 'Treating',
  planning: 'Planning',
  ready: 'Ready',
};

export const stageAssessmentSchema = z.object({
  stage: dischargeStageSchema,
  confidence: z.number().min(0).max(1),
  rationale: z.string(),
  indicators: z.array(z.object({ id: z.string(), label: z.string(), met: z.boolean(), evidence: z.string() })),
});

// One pipeline step of a request, logged to the terminal; sent back only when SIDEBAR_SERVER_DEBUG=true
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

// A chart record a card cites, and where it lives in the EHR so a source link can open it
export const chartSourceSchema = z.object({
  label: z.string(),
  location: nurseContextSchema,
  // Selects the record itself where the EHR supports it (today: notes)
  recordId: z.string().optional(),
});

// The co-design information context: Discharge Navigation on Navigators › Discharge, Patient
// Overview everywhere else. It picks the research list; the open tab itself is sent as "tab".
export const workflowSchema = z.enum(['overview', 'discharge']);
export const workflowOf = (tab: z.infer<typeof nurseContextSchema>): z.infer<typeof workflowSchema> => (tab.activity === 'Navigators' && tab.subtab === 'Discharge' ? 'discharge' : 'overview');

// A card the nurse locked: kept on every tab, regenerated from the current chart
export const lockedCardSchema = z.object({ id: z.string(), title: z.string(), about: z.string() });

// What the component asks for (composeSidebar): the context, the tab, the confirmed stage, and the
// cards the nurse locked or removed
export const composeRequestSchema = z.object({
  context: workflowSchema,
  tab: nurseContextSchema,
  // Index into dischargeStages, as confirmed by the nurse; null on first load uses the detected stage
  stage: z.number().int().min(0).max(dischargeStages.length - 1).nullable().default(null),
  lockedCards: z.array(lockedCardSchema).default([]),
  removedCardIds: z.array(z.string()).default([]),
});

// Add Card: the topics the nurse picked, and the cards already shown so none is duplicated
export const cardsRequestSchema = z.object({
  context: workflowSchema,
  tab: nurseContextSchema,
  stage: z.number().int().min(0).max(dischargeStages.length - 1),
  topics: z.array(z.string()).min(1),
  existingCards: z.array(lockedCardSchema).default([]),
});

// A source record in the payload. sourceTitle names the EHR place it lives in, which the component's
// Source sentence links to; location is where the EHR opens it.
export const payloadRecordSchema = z.object({
  id: z.string(),
  label: z.string(),
  value: z.string(),
  sourceTitle: z.string(),
  sourceDocumentId: z.string(),
  date: z.string().optional(),
  timestamp: z.string().optional(),
  location: nurseContextSchema,
  recordId: z.string().optional(),
  // Changes whenever the chart record itself changes, so the sidebar marks real EHR changes only
  version: z.string(),
});

const sourced = { sourceId: z.string() };
export const payloadCardSchema = z.object({
  id: z.string(),
  title: z.string(),
  about: z.string(),
  category: z.enum(['background', 'clinical', 'care', 'education', 'discharge', 'updates']),
  type: z.enum(['info', 'list', 'metric', 'checklist', 'tracker', 'calendar']),
  sourceIds: z.array(z.string()).min(1),
  rows: z.array(z.object({ label: z.string(), value: z.string(), status: z.string().optional(), ...sourced })).optional(),
  items: z.array(z.object({ title: z.string(), detail: z.string().optional(), date: z.string().optional(), ...sourced })).optional(),
  metrics: z.array(z.object({ key: z.string(), label: z.string(), value: z.string(), unit: z.string(), date: z.string(), time: z.string().optional(), series: z.array(z.object({ id: z.string(), value: z.string(), date: z.string(), time: z.string().optional() })) })).optional(),
  tasks: z.array(z.object({ id: z.string(), title: z.string(), done: z.boolean(), ...sourced })).optional(),
  nodes: z.array(z.object({ label: z.string(), status: z.enum(['completed', 'in-progress', 'pending']), statusLabel: z.string().optional(), date: z.string().optional(), ...sourced })).optional(),
  events: z.array(z.object({ title: z.string(), date: z.string(), status: z.string().optional(), ...sourced })).optional(),
});

// An Add Card topic: a lower-priority co-design topic, and whether this chart has anything for it
export const optionalTopicSchema = z.object({ topic: z.string(), available: z.boolean() });

export const sidebarPayloadSchema = z.object({
  patient: z.object({ id: z.string(), name: z.string(), mrn: z.string() }),
  stages: z.array(z.object({ label: z.string(), records: z.array(payloadRecordSchema) })),
  stage: z.number().int(),
  context: workflowSchema,
  cards: z.array(payloadCardSchema),
  optionalTopics: z.array(optionalTopicSchema),
  // The stage the chart points to now, which the EHR proposes when it differs from "stage"
  detectedStage: z.number().int(),
  // The chart's latest charted time: a record charted after the previous payload's asOf is new
  asOf: z.string(),
  debug: z.array(debugStepSchema).optional(),
});

// The answer to an Add Card request: new cards, plus records they cite, and topics with nothing to show
export const cardsResponseSchema = z.object({
  cards: z.array(payloadCardSchema),
  records: z.array(payloadRecordSchema),
  notFound: z.array(z.string()),
  debug: z.array(debugStepSchema).optional(),
});

// POST .../compose answers with one JSON line per event: progress as the work happens, then the
// payload, or an error
export const composeEventSchema = z.discriminatedUnion('event', [
  z.object({ event: z.literal('progress'), message: z.string() }),
  // The detected care stage on a first load, sent as soon as it's known, before the cards
  z.object({ event: z.literal('stage'), stage: z.number().int().min(0), label: z.string() }),
  z.object({ event: z.literal('payload'), payload: sidebarPayloadSchema }),
  z.object({ event: z.literal('error'), error: z.string(), debug: z.array(debugStepSchema).optional() }),
]);

export type DischargeStage = z.infer<typeof dischargeStageSchema>;
export type StageAssessment = z.infer<typeof stageAssessmentSchema>;
export type DebugStep = z.infer<typeof debugStepSchema>;
export type ChartSource = z.infer<typeof chartSourceSchema>;
export type Workflow = z.infer<typeof workflowSchema>;
export type LockedCard = z.infer<typeof lockedCardSchema>;
export type ComposeRequest = z.infer<typeof composeRequestSchema>;
export type CardsRequest = z.infer<typeof cardsRequestSchema>;
export type PayloadRecord = z.infer<typeof payloadRecordSchema>;
export type PayloadCard = z.infer<typeof payloadCardSchema>;
export type OptionalTopic = z.infer<typeof optionalTopicSchema>;
export type SidebarPayload = z.infer<typeof sidebarPayloadSchema>;
export type CardsResponse = z.infer<typeof cardsResponseSchema>;
export type ComposeEvent = z.infer<typeof composeEventSchema>;
