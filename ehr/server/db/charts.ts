import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import {
  administrationSchema, assessmentSchema, assignmentSchema, bookmarkSchema, conditionSchema, documentSchema, encounterSchema, episodeSchema,
  intakeOutputSchema, ldaSchema, medicationSchema, noteSchema, observationSchema, orderSchema, patientSchema, reportSchema, taskSchema, worklistItemSchema,
} from '@app/contracts';
import { anneBrooks } from '../data/seed/patients/anne-brooks';
import { carlDavis } from '../data/seed/patients/carl-davis';
import { sliceAt, type Timeline } from './timeline';

// The demo's patients, one per timeline (data/seed/patients/*.ts)
export const timelines: Timeline[] = [anneBrooks, carlDavis];

// Every table holding a patient's chart rows
const chartTables = ['patients', 'encounters', 'assignments', 'observations', 'conditions', 'medications', 'administrations', 'orders', 'reports', 'intake_output', 'assessments', 'ldas', 'documents', 'episodes', 'bookmarks', 'notes', 'tasks', 'worklist_items'];

// Moves a patient's chart to their timeline cut at stage `index`, and records that stage. Only what
// differs between the stage the chart was at and the new one is written: records that appear are
// added, records that changed are replaced, and records that don't exist yet at the new stage are
// removed. Everything else is left alone, including the nurse's own edits. With no previous stage
// (seeding) the whole chart is written. The caller runs it inside a transaction.
export function writeStage(db: DatabaseSync, timeline: Timeline, index: number) {
  const row = db.prepare('SELECT stage FROM patient_stages WHERE patient_id = ?').get(timeline.key) as { stage: number } | undefined;
  const before = row ? rowsOf(sliceAt(timeline, row.stage)) : new Map<string, Map<string, string>>();
  const after = rowsOf(sliceAt(timeline, index));
  for (const table of chartTables) {
    const old = before.get(table) ?? new Map<string, string>();
    const next = after.get(table) ?? new Map<string, string>();
    for (const id of old.keys()) if (!next.has(id)) db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id);
    for (const [id, values] of next) {
      if (old.get(id) === values) continue;
      const record = JSON.parse(values) as Record<string, SQLInputValue>;
      const columns = Object.keys(record);
      db.prepare(`INSERT OR REPLACE INTO ${table} (${columns.map((column) => `"${column}"`).join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`).run(...Object.values(record));
    }
  }
  db.prepare('INSERT INTO patient_stages (patient_id, stage) VALUES (?, ?) ON CONFLICT (patient_id) DO UPDATE SET stage = excluded.stage').run(timeline.key, index);
}

// Puts a patient back at the first stage exactly as seeded, discarding everything done since
export function resetPatient(db: DatabaseSync, timeline: Timeline) {
  for (const table of chartTables) db.prepare(`DELETE FROM ${table} WHERE ${table === 'patients' ? 'id' : 'patient_id'} = ?`).run(timeline.key);
  db.prepare('DELETE FROM patient_stages WHERE patient_id = ?').run(timeline.key);
  writeStage(db, timeline, 0);
}

// A stage's chart as table rows: table -> record id -> the row's column values as JSON, so two
// stages' versions of a record compare as strings
function rowsOf(data: ReturnType<typeof sliceAt>) {
  const tables = new Map<string, Map<string, string>>();
  writeChart(data, (table, columns, values) => {
    if (!tables.has(table)) tables.set(table, new Map());
    tables.get(table)!.set(String(values[0]), JSON.stringify(Object.fromEntries(columns.map((column, at) => [column, values[at]]))));
  });
  return tables;
}

// Every row of a stage's chart, as (table, columns, values); the id is always the first column
function writeChart(data: ReturnType<typeof sliceAt>, insert: (table: string, columns: string[], values: SQLInputValue[]) => void) {
  const patient = patientSchema.parse(data.patient);
  insert('patients', ['id', 'mrn', 'name_json', 'birth_date', 'sex', 'allergies_json', 'code_status', 'profile_json', 'demographics_json', 'history_json'],
    [patient.id, patient.mrn, JSON.stringify(patient.name), patient.birthDate, patient.sex, JSON.stringify(patient.allergies), patient.codeStatus, JSON.stringify(patient.profile), JSON.stringify(patient.demographics), JSON.stringify(patient.history)]);
  for (const item of data.encounters) { const value = encounterSchema.parse(item); insert('encounters', ['id', 'patient_id', 'type', 'status', 'department', 'room', 'provider_id', 'reason', 'started_at', 'ended_at'], [value.id, value.patientId, value.type, value.status, value.department, value.room, value.providerId, value.reason, value.startedAt, value.endedAt]); }
  for (const item of data.assignments) { const value = assignmentSchema.parse(item); insert('assignments', ['id', 'patient_id', 'practitioner_id', 'started_at', 'ended_at'], [value.id, value.patientId, value.practitionerId, value.startedAt, value.endedAt]); }
  for (const item of data.observations) { const value = observationSchema.parse(item); insert('observations', ['id', 'patient_id', 'category', 'panel', 'code_json', 'value', 'unit', 'reference_range_json', 'effective_at', 'performer_id'], [value.id, value.patientId, value.category, value.panel, JSON.stringify(value.code), value.value, value.unit, JSON.stringify(value.referenceRange), value.effectiveAt, value.performerId]); }
  for (const item of data.conditions) { const value = conditionSchema.parse(item); insert('conditions', ['id', 'patient_id', 'display', 'code', 'principal', 'noted_at', 'status'], [value.id, value.patientId, value.display, value.code, value.principal ? 1 : 0, value.notedAt, value.status]); }
  for (const item of data.medications) { const value = medicationSchema.parse(item); insert('medications', ['id', 'patient_id', 'display', 'dose', 'route', 'frequency', 'kind', 'status', 'indication', 'prescriber_id', 'started_at', 'ended_at', 'comment'], [value.id, value.patientId, value.display, value.dose, value.route, value.frequency, value.kind, value.status, value.indication, value.prescriberId, value.startedAt, value.endedAt, value.comment]); }
  for (const item of data.administrations) { const value = administrationSchema.parse(item); insert('administrations', ['id', 'patient_id', 'medication_id', 'scheduled_at', 'status', 'dose', 'administered_at', 'performer_id', 'comment'], [value.id, value.patientId, value.medicationId, value.scheduledAt, value.status, value.dose, value.administeredAt, value.performerId, value.comment]); }
  for (const item of data.orders) { const value = orderSchema.parse(item); insert('orders', ['id', 'patient_id', 'category', 'display', 'detail', 'priority', 'status', 'mode', 'ordered_by_id', 'entered_by_id', 'ordered_at', 'ended_at', 'cosigned_at', 'release_on'], [value.id, value.patientId, value.category, value.display, value.detail, value.priority, value.status, value.mode, value.orderedById, value.enteredById, value.orderedAt, value.endedAt, value.cosignedAt, value.releaseOn]); }
  for (const item of data.reports) { const value = reportSchema.parse(item); insert('reports', ['id', 'patient_id', 'category', 'display', 'status', 'ordered_by_id', 'performer', 'performed_at', 'measurements_json', 'findings', 'impression'], [value.id, value.patientId, value.category, value.display, value.status, value.orderedById, value.performer, value.performedAt, JSON.stringify(value.measurements), value.findings, value.impression]); }
  for (const item of data.intakeOutput) { const value = intakeOutputSchema.parse(item); insert('intake_output', ['id', 'patient_id', 'direction', 'type', 'volume_ml', 'recorded_at', 'performer_id'], [value.id, value.patientId, value.direction, value.type, value.volumeMl, value.recordedAt, value.performerId]); }
  for (const item of data.assessments) { const value = assessmentSchema.parse(item); insert('assessments', ['id', 'patient_id', 'group', 'finding', 'abnormal', 'recorded_at', 'performer_id'], [value.id, value.patientId, value.group, value.finding, value.abnormal ? 1 : 0, value.recordedAt, value.performerId]); }
  for (const item of data.ldas) { const value = ldaSchema.parse(item); insert('ldas', ['id', 'patient_id', 'type', 'site', 'detail', 'placed_at', 'removed_at', 'assessments_json'], [value.id, value.patientId, value.type, value.site, value.detail, value.placedAt, value.removedAt, JSON.stringify(value.assessments)]); }
  for (const item of data.documents) { const value = documentSchema.parse(item); insert('documents', ['id', 'patient_id', 'kind', 'display', 'type', 'status', 'signed_by', 'detail', 'created_at'], [value.id, value.patientId, value.kind, value.display, value.type, value.status, value.signedBy, value.detail, value.createdAt]); }
  for (const item of data.episodes) { const value = episodeSchema.parse(item); insert('episodes', ['id', 'patient_id', 'display', 'type', 'status', 'provider_id', 'started_at', 'ended_at'], [value.id, value.patientId, value.display, value.type, value.status, value.providerId, value.startedAt, value.endedAt]); }
  for (const item of data.bookmarks) { const value = bookmarkSchema.parse(item); insert('bookmarks', ['id', 'patient_id', 'label', 'source', 'note', 'created_by_id', 'created_at'], [value.id, value.patientId, value.label, value.source, value.note, value.createdById, value.createdAt]); }
  for (const item of data.notes) { const value = noteSchema.parse(item); insert('notes', ['id', 'patient_id', 'author_id', 'type', 'service', 'status', 'text', 'created_at'], [value.id, value.patientId, value.authorId, value.type, value.service, value.status, value.text, value.createdAt]); }
  for (const item of data.tasks) { const value = taskSchema.parse(item); insert('tasks', ['id', 'patient_id', 'label', 'completed', 'completed_by', 'completed_at'], [value.id, value.patientId, value.label, value.completed ? 1 : 0, value.completedBy, value.completedAt]); }
  for (const item of data.worklist) { const value = worklistItemSchema.parse(item); insert('worklist_items', ['id', 'patient_id', 'kind', 'label', 'due_at', 'completed_at'], [value.id, value.patientId, value.kind, value.label, value.dueAt, value.completedAt]); }
}
