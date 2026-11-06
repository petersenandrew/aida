import type { PatientChart, Patient, PatientList, Practitioner, Task } from '@app/contracts';

export interface EhrRepo {
  listPatients(): Promise<Patient[]>;
  listPatientLists(): Promise<PatientList[]>;
  getPatientChart(patientId: string): Promise<PatientChart | null>;
  getPractitioners(): Promise<Practitioner[]>;
  updateTask(patientId: string, taskId: string, completed: boolean, practitionerId: string): Promise<Task | null>;
}
