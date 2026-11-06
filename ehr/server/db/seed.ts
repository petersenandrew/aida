import { readFileSync, rmSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { SQLInputValue } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import {
  administrationSchema, assessmentSchema, assignmentSchema, bookmarkSchema, conditionSchema, documentSchema, encounterSchema, episodeSchema,
  intakeOutputSchema, ldaSchema, medicationSchema, noteSchema, observationSchema, orderSchema, patientSchema, practitionerSchema, reportSchema, taskSchema, worklistItemSchema,
} from '@app/contracts';
import { initializeDatabase } from '../src/repo.sqlite';
import { anneBrooks } from '../data/seed/patients/anne-brooks';
import { carlDavis } from '../data/seed/patients/carl-davis';
import { sliceAt } from './timeline';

const here = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(here, '..');
const dbPath = process.env.DB_PATH ?? path.resolve(serverDir, 'data/ehr.db');
mkdirSync(path.dirname(dbPath), { recursive: true });
rmSync(dbPath, { force: true });
const db = new DatabaseSync(dbPath);
initializeDatabase(db);
// One transaction for the whole seed: per-row commits each sync to disk and take minutes
db.exec('BEGIN');
const insert = (table: string, columns: string[], values: SQLInputValue[]) => {
  db.prepare(`INSERT INTO ${table} (${columns.map((column) => `"${column}"`).join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`).run(...values);
};
const practitionerColumns = ['id', 'name', 'role', 'department'];
for (const item of JSON.parse(readFileSync(path.resolve(serverDir, 'data/seed/practitioners.json'), 'utf8'))) {
  const practitioner = practitionerSchema.parse(item);
  insert('practitioners', practitionerColumns, [practitioner.id, practitioner.name, practitioner.role, practitioner.department]);
}
// Each demo patient's stay is one timeline (data/seed/patients/*.ts), seeded as one patient per
// discharge stage: anne-1 … anne-4, carl-1 … carl-4. Each stage gets a patient list.
const timelines = [anneBrooks, carlDavis];
const stageCount = timelines[0].stages.length;
const charts = timelines.flatMap((timeline) => timeline.stages.map((_, index) => sliceAt(timeline, index)));
for (let index = 0; index < stageCount; index++) {
  const name = `Stage ${index + 1} · ${timelines[0].stages[index].name}`;
  insert('patient_lists', ['id', 'name', 'position', 'patient_ids_json'], [`stage-${index + 1}`, name, index, JSON.stringify(timelines.map((timeline) => `${timeline.key}-${index + 1}`))]);
}
for (const data of charts) {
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
db.exec('COMMIT');
db.close();
console.log(`Seeded ${dbPath}: ${charts.length} stage patients from ${timelines.length} timelines`);
