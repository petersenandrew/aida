// Data contracts shared by the EHR and the sidebar. The EHR server returns these
// shapes, and the sidebar server validates them when it reads from the EHR API.
import { z } from 'zod';

export const practitionerSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.enum(['physician', 'nurse']),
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
});

export const encounterSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  type: z.string(),
  status: z.enum(['in-progress', 'finished']),
  room: z.string(),
  startedAt: z.string(),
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
  status: z.enum(['active', 'resolved']),
});

export const medicationSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  display: z.string(),
  dose: z.string(),
  route: z.string(),
  status: z.enum(['active', 'held']),
});

export const noteSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  authorId: z.string(),
  type: z.string(),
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

export const checklistPatchSchema = z.object({
  completed: z.boolean(),
});

export const patientChartSchema = z.object({
  patient: patientSchema,
  encounter: encounterSchema.nullable(),
  assignments: z.array(assignmentSchema),
  observations: z.array(observationSchema),
  conditions: z.array(conditionSchema),
  medications: z.array(medicationSchema),
  notes: z.array(noteSchema),
  tasks: z.array(taskSchema),
});

export type Practitioner = z.infer<typeof practitionerSchema>;
export type Patient = z.infer<typeof patientSchema>;
export type Encounter = z.infer<typeof encounterSchema>;
export type Assignment = z.infer<typeof assignmentSchema>;
export type Observation = z.infer<typeof observationSchema>;
export type Condition = z.infer<typeof conditionSchema>;
export type Medication = z.infer<typeof medicationSchema>;
export type Note = z.infer<typeof noteSchema>;
export type Task = z.infer<typeof taskSchema>;
export type PatientChart = z.infer<typeof patientChartSchema>;
