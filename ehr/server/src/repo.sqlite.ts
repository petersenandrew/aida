import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import type { Patient, PatientChart, Practitioner, Task } from '@app/contracts';
import { assignmentSchema, conditionSchema, encounterSchema, medicationSchema, noteSchema, observationSchema, patientSchema, practitionerSchema, taskSchema } from '@app/contracts';
import type { EhrRepo } from './repo';

type Row = Record<string, unknown>;
const here = path.dirname(fileURLToPath(import.meta.url));

function parseJson<T>(value: unknown): T {
  return JSON.parse(String(value)) as T;
}

export class SqliteEhrRepo implements EhrRepo {
  private readonly db: DatabaseSync;

  constructor(dbPath = process.env.DB_PATH ?? path.resolve(here, '../data/ehr.db')) {
    this.db = new DatabaseSync(dbPath);
  }

  async listPatients(): Promise<Patient[]> {
    const rows = this.db.prepare('SELECT * FROM patients ORDER BY name_json').all() as Row[];
    return rows.map((row) => patientSchema.parse({
      id: row.id, mrn: row.mrn, name: parseJson(row.name_json), birthDate: row.birth_date,
      sex: row.sex, allergies: parseJson(row.allergies_json), codeStatus: row.code_status, profile: parseJson(row.profile_json),
    }));
  }

  async getPatientChart(patientId: string): Promise<PatientChart | null> {
    const patientRow = this.db.prepare('SELECT * FROM patients WHERE id = ?').get(patientId) as Row | undefined;
    if (!patientRow) return null;
    const patient = patientSchema.parse({
      id: patientRow.id, mrn: patientRow.mrn, name: parseJson(patientRow.name_json), birthDate: patientRow.birth_date,
      sex: patientRow.sex, allergies: parseJson(patientRow.allergies_json), codeStatus: patientRow.code_status, profile: parseJson(patientRow.profile_json),
    });
    const rows = (sql: string) => this.db.prepare(sql).all(patientId) as Row[];
    const encounterRow = rows('SELECT * FROM encounters WHERE patient_id = ? ORDER BY started_at DESC LIMIT 1')[0];
    const encounter = encounterRow ? encounterSchema.parse({
      id: encounterRow.id, patientId: encounterRow.patient_id, type: encounterRow.type, status: encounterRow.status,
      room: encounterRow.room, startedAt: encounterRow.started_at,
    }) : null;
    const assignments = rows('SELECT * FROM assignments WHERE patient_id = ?').map((row) => assignmentSchema.parse({
      id: row.id, patientId: row.patient_id, practitionerId: row.practitioner_id, startedAt: row.started_at, endedAt: row.ended_at,
    }));
    const observations = rows('SELECT * FROM observations WHERE patient_id = ? ORDER BY effective_at DESC').map((row) => observationSchema.parse({
      id: row.id, patientId: row.patient_id, category: row.category, code: parseJson(row.code_json), value: row.value,
      unit: row.unit, referenceRange: parseJson(row.reference_range_json), effectiveAt: row.effective_at, performerId: row.performer_id,
    }));
    const conditions = rows('SELECT * FROM conditions WHERE patient_id = ?').map((row) => conditionSchema.parse({
      id: row.id, patientId: row.patient_id, display: row.display, status: row.status,
    }));
    const medications = rows('SELECT * FROM medications WHERE patient_id = ?').map((row) => medicationSchema.parse({
      id: row.id, patientId: row.patient_id, display: row.display, dose: row.dose, route: row.route, status: row.status,
    }));
    const notes = rows('SELECT * FROM notes WHERE patient_id = ? ORDER BY created_at DESC').map((row) => noteSchema.parse({
      id: row.id, patientId: row.patient_id, authorId: row.author_id, type: row.type, text: row.text, createdAt: row.created_at,
    }));
    const tasks = rows('SELECT * FROM tasks WHERE patient_id = ?').map((row) => taskSchema.parse({
      id: row.id, patientId: row.patient_id, label: row.label, completed: Boolean(row.completed),
      completedBy: row.completed_by, completedAt: row.completed_at,
    }));
    return { patient, encounter, assignments, observations, conditions, medications, notes, tasks };
  }

  async getPractitioners(): Promise<Practitioner[]> {
    const rows = this.db.prepare('SELECT * FROM practitioners ORDER BY name').all() as Row[];
    return rows.map((row) => practitionerSchema.parse(row));
  }

  async updateTask(patientId: string, taskId: string, completed: boolean, practitionerId: string): Promise<Task | null> {
    const result = this.db.prepare('UPDATE tasks SET completed = ?, completed_by = ?, completed_at = ? WHERE id = ? AND patient_id = ?')
      .run(completed ? 1 : 0, completed ? practitionerId : null, completed ? new Date().toISOString() : null, taskId, patientId);
    if (result.changes === 0) return null;
    const row = this.db.prepare('SELECT * FROM tasks WHERE id = ? AND patient_id = ?').get(taskId, patientId) as Row;
    return taskSchema.parse({ id: row.id, patientId: row.patient_id, label: row.label, completed: Boolean(row.completed), completedBy: row.completed_by, completedAt: row.completed_at });
  }

  close() {
    this.db.close();
  }
}

export function createEhrRepo() {
  return new SqliteEhrRepo();
}

export function initializeDatabase(db: DatabaseSync) {
  db.exec(readFileSync(path.resolve(here, '../db/schema.sql'), 'utf8'));
}
