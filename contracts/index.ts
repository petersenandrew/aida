// Data contracts shared by the EHR and the sidebar. The EHR server returns these
// shapes, and the sidebar server validates them when it reads from the EHR API.
// Timestamps are local wall-clock ISO strings without an offset (e.g. 2026-10-21T08:00:00).
import { z } from 'zod';

export const practitionerSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.enum(['physician', 'nurse', 'pharmacist', 'therapist', 'case-manager']),
  department: z.string(),
});

export const patientSchema = z.object({
  id: z.string(),
  mrn: z.string(),
  name: z.object({ given: z.string(), family: z.string() }),
  birthDate: z.string(),
  sex: z.enum(['F', 'M', 'X']),
  allergies: z.array(z.string()),
  codeStatus: z.string(),
  profile: z.object({
    language: z.string(),
    location: z.string(),
    legalGuardian: z.string(),
    primaryCoverage: z.string(),
    covidVaccine: z.string(),
    isolation: z.string(),
    expectedDischarge: z.string(),
    gmlos: z.string(),
    heightCm: z.number(),
    attendingId: z.string(),
  }),
  demographics: z.object({
    preferredName: z.string(),
    genderIdentity: z.string(),
    maritalStatus: z.string(),
    race: z.string(),
    ethnicity: z.string(),
    religion: z.string(),
    interpreterNeeded: z.boolean(),
    address: z.string(),
    phone: z.string(),
    email: z.string(),
    employer: z.string(),
    primaryCareProvider: z.string(),
    preferredPharmacy: z.string(),
    secondaryCoverage: z.string(),
    memberId: z.string(),
    advanceDirective: z.string(),
    emergencyContacts: z.array(z.object({ name: z.string(), relationship: z.string(), phone: z.string() })),
  }),
  history: z.object({
    medical: z.array(z.string()),
    surgical: z.array(z.string()),
    family: z.array(z.string()),
    social: z.array(z.string()),
  }),
});

export const encounterSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  type: z.string(),
  status: z.enum(['planned', 'in-progress', 'finished']),
  department: z.string(),
  room: z.string(),
  providerId: z.string(),
  reason: z.string(),
  startedAt: z.string(),
  endedAt: z.string().nullable(),
});

export const assignmentSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  practitionerId: z.string(),
  startedAt: z.string(),
  endedAt: z.string().nullable(),
});

export const observationSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  category: z.enum(['vital-signs', 'laboratory']),
  panel: z.string(),
  code: z.object({ code: z.string(), display: z.string() }),
  value: z.number(),
  unit: z.string(),
  referenceRange: z.object({ low: z.number(), high: z.number() }),
  effectiveAt: z.string(),
  performerId: z.string(),
});

export const conditionSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  display: z.string(),
  code: z.string(),
  principal: z.boolean(),
  notedAt: z.string(),
  status: z.enum(['active', 'resolved']),
});

export const medicationSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  display: z.string(),
  dose: z.string(),
  route: z.string(),
  frequency: z.string(),
  kind: z.enum(['scheduled', 'continuous', 'prn', 'home']),
  status: z.enum(['active', 'held', 'discontinued', 'completed']),
  indication: z.string(),
  prescriberId: z.string(),
  startedAt: z.string(),
  endedAt: z.string().nullable(),
  comment: z.string(),
});

export const administrationSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  medicationId: z.string(),
  scheduledAt: z.string(),
  status: z.enum(['given', 'due', 'held', 'refused', 'new-bag', 'rate-change', 'rate-verified', 'stopped']),
  dose: z.string(),
  administeredAt: z.string().nullable(),
  performerId: z.string().nullable(),
  comment: z.string(),
});

export const orderSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  category: z.string(),
  display: z.string(),
  detail: z.string(),
  priority: z.enum(['Routine', 'STAT', 'Urgent', 'Timed']),
  status: z.enum(['active', 'completed', 'discontinued', 'pended', 'signed-held']),
  mode: z.enum(['standard', 'verbal', 'phone', 'protocol']),
  orderedById: z.string(),
  enteredById: z.string(),
  orderedAt: z.string(),
  endedAt: z.string().nullable(),
  cosignedAt: z.string().nullable(),
  releaseOn: z.string().nullable(),
});

export const reportSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  category: z.enum(['imaging', 'microbiology', 'cardiology', 'procedure', 'surgery', 'pathology']),
  display: z.string(),
  status: z.enum(['final', 'preliminary', 'pending']),
  orderedById: z.string(),
  performer: z.string(),
  performedAt: z.string(),
  measurements: z.array(z.object({ label: z.string(), value: z.string(), abnormal: z.boolean() })),
  findings: z.string(),
  impression: z.string(),
});

export const intakeOutputSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  direction: z.enum(['intake', 'output']),
  type: z.string(),
  volumeMl: z.number(),
  recordedAt: z.string(),
  performerId: z.string(),
});

export const assessmentSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  group: z.string(),
  finding: z.string(),
  abnormal: z.boolean(),
  recordedAt: z.string(),
  performerId: z.string(),
});

export const ldaSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  type: z.string(),
  site: z.string(),
  detail: z.string(),
  placedAt: z.string(),
  removedAt: z.string().nullable(),
  assessments: z.array(z.object({ recordedAt: z.string(), finding: z.string(), performerId: z.string() })),
});

export const documentSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  kind: z.enum(['consent', 'media']),
  display: z.string(),
  type: z.string(),
  status: z.string(),
  signedBy: z.string().nullable(),
  detail: z.string(),
  createdAt: z.string(),
});

export const episodeSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  display: z.string(),
  type: z.string(),
  status: z.enum(['active', 'resolved']),
  providerId: z.string(),
  startedAt: z.string(),
  endedAt: z.string().nullable(),
});

export const bookmarkSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  label: z.string(),
  source: z.string(),
  note: z.string(),
  createdById: z.string(),
  createdAt: z.string(),
});

export const noteSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  authorId: z.string(),
  type: z.string(),
  service: z.string(),
  status: z.enum(['signed', 'pended']),
  text: z.string(),
  createdAt: z.string(),
});

export const taskSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  label: z.string(),
  completed: z.boolean(),
  completedBy: z.string().nullable(),
  completedAt: z.string().nullable(),
});

// Open nursing work behind the patient list's flag columns. An item is open until completedAt is set.
export const worklistItemSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  kind: z.enum(['unacknowledged-order', 'panic-result', 'pain-reassessment', 'shift-documentation', 'admission-documentation']),
  label: z.string(),
  dueAt: z.string().nullable(),
  completedAt: z.string().nullable(),
});

// A named patient list (Epic "My Lists"). The demo has one per discharge stage.
export const patientListSchema = z.object({
  id: z.string(),
  name: z.string(),
  patientIds: z.array(z.string()),
});

export const checklistPatchSchema = z.object({
  completed: z.boolean(),
});

export const patientChartSchema = z.object({
  patient: patientSchema,
  encounter: encounterSchema.nullable(),
  encounters: z.array(encounterSchema),
  assignments: z.array(assignmentSchema),
  observations: z.array(observationSchema),
  conditions: z.array(conditionSchema),
  medications: z.array(medicationSchema),
  administrations: z.array(administrationSchema),
  orders: z.array(orderSchema),
  reports: z.array(reportSchema),
  intakeOutput: z.array(intakeOutputSchema),
  assessments: z.array(assessmentSchema),
  ldas: z.array(ldaSchema),
  documents: z.array(documentSchema),
  episodes: z.array(episodeSchema),
  bookmarks: z.array(bookmarkSchema),
  notes: z.array(noteSchema),
  tasks: z.array(taskSchema),
  worklist: z.array(worklistItemSchema),
});

// What the nurse is looking at right now. The EHR posts this to the sidebar iframe
// whenever the center activity or its sub-tab changes.
export const nurseContextSchema = z.object({
  activity: z.string(),
  subtab: z.string().nullable(),
});

export const nurseContextMessageSchema = z.object({
  type: z.literal('aida:nurse-context'),
  context: nurseContextSchema,
});

// The sidebar asks the EHR to open where a fact came from (a source link). The EHR switches the
// center pane to that activity and sub-tab, then posts the new nurse context back as usual.
// recordId, when given, selects that record in views that list records (today: Notes).
export const openSourceMessageSchema = z.object({
  type: z.literal('aida:open-source'),
  location: nurseContextSchema,
  recordId: z.string().optional(),
});

export type Practitioner = z.infer<typeof practitionerSchema>;
export type Patient = z.infer<typeof patientSchema>;
export type Encounter = z.infer<typeof encounterSchema>;
export type Assignment = z.infer<typeof assignmentSchema>;
export type Observation = z.infer<typeof observationSchema>;
export type Condition = z.infer<typeof conditionSchema>;
export type Medication = z.infer<typeof medicationSchema>;
export type Administration = z.infer<typeof administrationSchema>;
export type Order = z.infer<typeof orderSchema>;
export type Report = z.infer<typeof reportSchema>;
export type IntakeOutput = z.infer<typeof intakeOutputSchema>;
export type Assessment = z.infer<typeof assessmentSchema>;
export type Lda = z.infer<typeof ldaSchema>;
export type ChartDocument = z.infer<typeof documentSchema>;
export type Episode = z.infer<typeof episodeSchema>;
export type Bookmark = z.infer<typeof bookmarkSchema>;
export type Note = z.infer<typeof noteSchema>;
export type Task = z.infer<typeof taskSchema>;
export type WorklistItem = z.infer<typeof worklistItemSchema>;
export type PatientChart = z.infer<typeof patientChartSchema>;
export type PatientList = z.infer<typeof patientListSchema>;
export type NurseContext = z.infer<typeof nurseContextSchema>;
export type NurseContextMessage = z.infer<typeof nurseContextMessageSchema>;
export type OpenSourceMessage = z.infer<typeof openSourceMessageSchema>;
