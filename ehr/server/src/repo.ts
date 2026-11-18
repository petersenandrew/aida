import type { PatientChart, Patient, PatientList, PatientStage, Practitioner, Task } from '@app/contracts';

export interface EhrRepo {
  listPatients(): Promise<Patient[]>;
  listPatientLists(): Promise<PatientList[]>;
  getPatientChart(patientId: string): Promise<PatientChart | null>;
  getPractitioners(): Promise<Practitioner[]>;
  listPatientStages(): Promise<PatientStage[]>;
  // Null when the patient or stage doesn't exist
  setPatientStage(patientId: string, stage: number): Promise<PatientStage | null>;
  // The demo's Reset: every patient back at their first stage, as seeded
  resetPatients(): Promise<PatientStage[]>;
  updateTask(patientId: string, taskId: string, completed: boolean, practitionerId: string): Promise<Task | null>;
}
