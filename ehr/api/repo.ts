import type {
  Assignment, Condition, Encounter, Medication, Note, Observation, Patient, Practitioner, Task,
} from '@app/shared';

export type PatientChart = {
  patient: Patient;
  encounter: Encounter | null;
  assignments: Assignment[];
  observations: Observation[];
  conditions: Condition[];
  medications: Medication[];
  notes: Note[];
  tasks: Task[];
};

export interface EhrRepo {
  listPatients(): Promise<Patient[]>;
  getPatientChart(patientId: string): Promise<PatientChart | null>;
  getPractitioners(): Promise<Practitioner[]>;
  updateTask(patientId: string, taskId: string, completed: boolean, practitionerId: string): Promise<Task | null>;
}
