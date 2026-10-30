import { readFileSync, readdirSync, rmSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { SQLInputValue } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import {
  assignmentSchema, conditionSchema, encounterSchema, medicationSchema, noteSchema, observationSchema,
  patientSchema, practitionerSchema, taskSchema,
} from '@app/contracts';
import { initializeDatabase } from '../src/repo.sqlite';

const here = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(here, '..');
const dbPath = process.env.DB_PATH ?? path.resolve(serverDir, 'data/ehr.db');
mkdirSync(path.dirname(dbPath), { recursive: true });
rmSync(dbPath, { force: true });
const db = new DatabaseSync(dbPath);
initializeDatabase(db);
const insert = (table: string, columns: string[], values: SQLInputValue[]) => {
  db.prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`).run(...values);
};
const practitionerColumns = ['id', 'name', 'role', 'department'];
for (const item of JSON.parse(readFileSync(path.resolve(serverDir, 'data/seed/practitioners.json'), 'utf8'))) {
  const practitioner = practitionerSchema.parse(item);
  insert('practitioners', practitionerColumns, [practitioner.id, practitioner.name, practitioner.role, practitioner.department]);
}
const patientDir = path.resolve(serverDir, 'data/seed/patients');
for (const file of readdirSync(patientDir).filter((name) => name.endsWith('.json'))) {
  const data = JSON.parse(readFileSync(path.join(patientDir, file), 'utf8'));
  const patient = patientSchema.parse(data.patient);
  insert('patients', ['id', 'mrn', 'name_json', 'birth_date', 'sex', 'allergies_json', 'code_status', 'profile_json'],
    [patient.id, patient.mrn, JSON.stringify(patient.name), patient.birthDate, patient.sex, JSON.stringify(patient.allergies), patient.codeStatus, JSON.stringify(patient.profile)]);
  for (const item of data.encounters) { const value = encounterSchema.parse(item); insert('encounters', ['id', 'patient_id', 'type', 'status', 'room', 'started_at'], [value.id, value.patientId, value.type, value.status, value.room, value.startedAt]); }
  for (const item of data.assignments) { const value = assignmentSchema.parse(item); insert('assignments', ['id', 'patient_id', 'practitioner_id', 'started_at', 'ended_at'], [value.id, value.patientId, value.practitionerId, value.startedAt, value.endedAt]); }
  for (const item of data.observations) { const value = observationSchema.parse(item); insert('observations', ['id', 'patient_id', 'category', 'code_json', 'value', 'unit', 'reference_range_json', 'effective_at', 'performer_id'], [value.id, value.patientId, value.category, JSON.stringify(value.code), value.value, value.unit, JSON.stringify(value.referenceRange), value.effectiveAt, value.performerId]); }
  for (const item of data.conditions) { const value = conditionSchema.parse(item); insert('conditions', ['id', 'patient_id', 'display', 'status'], [value.id, value.patientId, value.display, value.status]); }
  for (const item of data.medications) { const value = medicationSchema.parse(item); insert('medications', ['id', 'patient_id', 'display', 'dose', 'route', 'status'], [value.id, value.patientId, value.display, value.dose, value.route, value.status]); }
  for (const item of data.notes) { const value = noteSchema.parse(item); insert('notes', ['id', 'patient_id', 'author_id', 'type', 'text', 'created_at'], [value.id, value.patientId, value.authorId, value.type, value.text, value.createdAt]); }
  for (const item of data.tasks) { const value = taskSchema.parse(item); insert('tasks', ['id', 'patient_id', 'label', 'completed', 'completed_by', 'completed_at'], [value.id, value.patientId, value.label, value.completed ? 1 : 0, value.completedBy, value.completedAt]); }
}
db.close();
console.log(`Seeded ${dbPath}`);
