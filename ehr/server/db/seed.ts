import { readFileSync, rmSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { SQLInputValue } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { practitionerSchema } from '@app/contracts';
import { initializeDatabase } from '../src/repo.sqlite';
import { timelines, writeStage } from './charts';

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
// One patient per timeline, starting at the first discharge stage; the demo's stage menu moves them on
insert('patient_lists', ['id', 'name', 'position', 'patient_ids_json'], ['my-patients', 'My Patients', 0, JSON.stringify(timelines.map((timeline) => timeline.key))]);
for (const timeline of timelines) writeStage(db, timeline, 0);
db.exec('COMMIT');
db.close();
console.log(`Seeded ${dbPath}: ${timelines.length} patients`);
