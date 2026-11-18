import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import type { Patient, PatientChart, PatientList, PatientStage, Practitioner, Task } from '@app/contracts';
import {
  administrationSchema, assessmentSchema, assignmentSchema, bookmarkSchema, conditionSchema, documentSchema, encounterSchema, episodeSchema,
  intakeOutputSchema, ldaSchema, medicationSchema, noteSchema, observationSchema, orderSchema, patientListSchema, patientSchema, practitionerSchema, reportSchema, taskSchema, worklistItemSchema,
} from '@app/contracts';
import { resetPatient, timelines, writeStage } from '../db/charts';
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
      demographics: parseJson(row.demographics_json), history: parseJson(row.history_json),
    }));
  }

  async listPatientLists(): Promise<PatientList[]> {
    const rows = this.db.prepare('SELECT * FROM patient_lists ORDER BY position').all() as Row[];
    return rows.map((row) => patientListSchema.parse({ id: row.id, name: row.name, patientIds: parseJson(row.patient_ids_json) }));
  }

  async listPatientStages(): Promise<PatientStage[]> {
    const rows = this.db.prepare('SELECT * FROM patient_stages').all() as Row[];
    return timelines.flatMap((timeline) => {
      const row = rows.find((item) => item.patient_id === timeline.key);
      return row ? [{ patientId: timeline.key, stage: Number(row.stage), stages: timeline.stages.map((stage) => stage.name) }] : [];
    });
  }

  // Moves the patient's stay to another stage: only the records that differ between the two stages
  // are written, so everything else in the chart, the nurse's own edits included, stays as it is
  async setPatientStage(patientId: string, stage: number): Promise<PatientStage | null> {
    const timeline = timelines.find((item) => item.key === patientId);
    if (!timeline || !timeline.stages[stage]) return null;
    this.db.exec('BEGIN');
    try {
      writeStage(this.db, timeline, stage);
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
    return { patientId, stage, stages: timeline.stages.map((item) => item.name) };
  }

  async resetPatients(): Promise<PatientStage[]> {
    this.db.exec('BEGIN');
    try {
      for (const timeline of timelines) resetPatient(this.db, timeline);
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
    return this.listPatientStages();
  }

  async getPatientChart(patientId: string): Promise<PatientChart | null> {
    const patientRow = this.db.prepare('SELECT * FROM patients WHERE id = ?').get(patientId) as Row | undefined;
    if (!patientRow) return null;
    const patient = patientSchema.parse({
      id: patientRow.id, mrn: patientRow.mrn, name: parseJson(patientRow.name_json), birthDate: patientRow.birth_date,
      sex: patientRow.sex, allergies: parseJson(patientRow.allergies_json), codeStatus: patientRow.code_status, profile: parseJson(patientRow.profile_json),
      demographics: parseJson(patientRow.demographics_json), history: parseJson(patientRow.history_json),
    });
    const rows = (sql: string) => this.db.prepare(sql).all(patientId) as Row[];
    const encounters = rows('SELECT * FROM encounters WHERE patient_id = ? ORDER BY started_at DESC').map((row) => encounterSchema.parse({
      id: row.id, patientId: row.patient_id, type: row.type, status: row.status, department: row.department, room: row.room,
      providerId: row.provider_id, reason: row.reason, startedAt: row.started_at, endedAt: row.ended_at,
    }));
    // The current encounter is the one in progress; otherwise the most recent one that has started
    const encounter = encounters.find((item) => item.status === 'in-progress') ?? encounters.find((item) => item.status === 'finished') ?? null;
    const assignments = rows('SELECT * FROM assignments WHERE patient_id = ?').map((row) => assignmentSchema.parse({
      id: row.id, patientId: row.patient_id, practitionerId: row.practitioner_id, startedAt: row.started_at, endedAt: row.ended_at,
    }));
    const observations = rows('SELECT * FROM observations WHERE patient_id = ? ORDER BY effective_at DESC').map((row) => observationSchema.parse({
      id: row.id, patientId: row.patient_id, category: row.category, panel: row.panel, code: parseJson(row.code_json), value: row.value,
      unit: row.unit, referenceRange: parseJson(row.reference_range_json), effectiveAt: row.effective_at, performerId: row.performer_id,
    }));
    const conditions = rows('SELECT * FROM conditions WHERE patient_id = ? ORDER BY principal DESC, noted_at DESC').map((row) => conditionSchema.parse({
      id: row.id, patientId: row.patient_id, display: row.display, code: row.code, principal: Boolean(row.principal), notedAt: row.noted_at, status: row.status,
    }));
    const medications = rows('SELECT * FROM medications WHERE patient_id = ?').map((row) => medicationSchema.parse({
      id: row.id, patientId: row.patient_id, display: row.display, dose: row.dose, route: row.route, frequency: row.frequency, kind: row.kind,
      status: row.status, indication: row.indication, prescriberId: row.prescriber_id, startedAt: row.started_at, endedAt: row.ended_at, comment: row.comment,
    }));
    const administrations = rows('SELECT * FROM administrations WHERE patient_id = ? ORDER BY scheduled_at').map((row) => administrationSchema.parse({
      id: row.id, patientId: row.patient_id, medicationId: row.medication_id, scheduledAt: row.scheduled_at, status: row.status, dose: row.dose,
      administeredAt: row.administered_at, performerId: row.performer_id, comment: row.comment,
    }));
    const orders = rows('SELECT * FROM orders WHERE patient_id = ? ORDER BY ordered_at DESC').map((row) => orderSchema.parse({
      id: row.id, patientId: row.patient_id, category: row.category, display: row.display, detail: row.detail, priority: row.priority, status: row.status,
      mode: row.mode, orderedById: row.ordered_by_id, enteredById: row.entered_by_id, orderedAt: row.ordered_at, endedAt: row.ended_at,
      cosignedAt: row.cosigned_at, releaseOn: row.release_on,
    }));
    const reports = rows('SELECT * FROM reports WHERE patient_id = ? ORDER BY performed_at DESC').map((row) => reportSchema.parse({
      id: row.id, patientId: row.patient_id, category: row.category, display: row.display, status: row.status, orderedById: row.ordered_by_id,
      performer: row.performer, performedAt: row.performed_at, measurements: parseJson(row.measurements_json), findings: row.findings, impression: row.impression,
    }));
    const intakeOutput = rows('SELECT * FROM intake_output WHERE patient_id = ? ORDER BY recorded_at').map((row) => intakeOutputSchema.parse({
      id: row.id, patientId: row.patient_id, direction: row.direction, type: row.type, volumeMl: row.volume_ml, recordedAt: row.recorded_at, performerId: row.performer_id,
    }));
    const assessments = rows('SELECT * FROM assessments WHERE patient_id = ? ORDER BY recorded_at DESC').map((row) => assessmentSchema.parse({
      id: row.id, patientId: row.patient_id, group: row.group, finding: row.finding, abnormal: Boolean(row.abnormal), recordedAt: row.recorded_at, performerId: row.performer_id,
    }));
    const ldas = rows('SELECT * FROM ldas WHERE patient_id = ? ORDER BY placed_at DESC').map((row) => ldaSchema.parse({
      id: row.id, patientId: row.patient_id, type: row.type, site: row.site, detail: row.detail, placedAt: row.placed_at, removedAt: row.removed_at,
      assessments: parseJson(row.assessments_json),
    }));
    const documents = rows('SELECT * FROM documents WHERE patient_id = ? ORDER BY created_at DESC').map((row) => documentSchema.parse({
      id: row.id, patientId: row.patient_id, kind: row.kind, display: row.display, type: row.type, status: row.status, signedBy: row.signed_by,
      detail: row.detail, createdAt: row.created_at,
    }));
    const episodes = rows('SELECT * FROM episodes WHERE patient_id = ? ORDER BY started_at DESC').map((row) => episodeSchema.parse({
      id: row.id, patientId: row.patient_id, display: row.display, type: row.type, status: row.status, providerId: row.provider_id,
      startedAt: row.started_at, endedAt: row.ended_at,
    }));
    const bookmarks = rows('SELECT * FROM bookmarks WHERE patient_id = ? ORDER BY created_at DESC').map((row) => bookmarkSchema.parse({
      id: row.id, patientId: row.patient_id, label: row.label, source: row.source, note: row.note, createdById: row.created_by_id, createdAt: row.created_at,
    }));
    const notes = rows('SELECT * FROM notes WHERE patient_id = ? ORDER BY created_at DESC').map((row) => noteSchema.parse({
      id: row.id, patientId: row.patient_id, authorId: row.author_id, type: row.type, service: row.service, status: row.status, text: row.text, createdAt: row.created_at,
    }));
    const tasks = rows('SELECT * FROM tasks WHERE patient_id = ?').map((row) => taskSchema.parse({
      id: row.id, patientId: row.patient_id, label: row.label, completed: Boolean(row.completed),
      completedBy: row.completed_by, completedAt: row.completed_at,
    }));
    const worklist = rows('SELECT * FROM worklist_items WHERE patient_id = ?').map((row) => worklistItemSchema.parse({
      id: row.id, patientId: row.patient_id, kind: row.kind, label: row.label, dueAt: row.due_at, completedAt: row.completed_at,
    }));
    return {
      patient, encounter, encounters, assignments, observations, conditions, medications, administrations, orders, reports,
      intakeOutput, assessments, ldas, documents, episodes, bookmarks, notes, tasks, worklist,
    };
  }

  async getPractitioners(): Promise<Practitioner[]> {
    const rows = this.db.prepare('SELECT * FROM practitioners ORDER BY name').all() as Row[];
    return rows.map((row) => practitionerSchema.parse(row));
  }

  async updateTask(patientId: string, taskId: string, completed: boolean, practitionerId: string): Promise<Task | null> {
    // Stamped on the patient's chart clock (their latest charted time, zoneless like the rest of the
    // chart), so a task done in the demo reads as done "now" for that stay, not on today's date
    const { now } = this.db.prepare(`SELECT MAX(at) AS now FROM (
      SELECT effective_at AS at FROM observations WHERE patient_id = ?1
      UNION ALL SELECT administered_at FROM administrations WHERE patient_id = ?1 AND administered_at IS NOT NULL
      UNION ALL SELECT created_at FROM notes WHERE patient_id = ?1)`).get(patientId) as { now: string | null };
    const result = this.db.prepare('UPDATE tasks SET completed = ?, completed_by = ?, completed_at = ? WHERE id = ? AND patient_id = ?')
      .run(completed ? 1 : 0, completed ? practitionerId : null, completed ? now ?? new Date().toISOString().slice(0, 19) : null, taskId, patientId);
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
