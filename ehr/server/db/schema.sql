CREATE TABLE IF NOT EXISTS practitioners (id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, department TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS patients (id TEXT PRIMARY KEY, mrn TEXT NOT NULL, name_json TEXT NOT NULL, birth_date TEXT NOT NULL, sex TEXT NOT NULL, allergies_json TEXT NOT NULL, code_status TEXT NOT NULL, profile_json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS encounters (id TEXT PRIMARY KEY, patient_id TEXT NOT NULL, type TEXT NOT NULL, status TEXT NOT NULL, room TEXT NOT NULL, started_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS assignments (id TEXT PRIMARY KEY, patient_id TEXT NOT NULL, practitioner_id TEXT NOT NULL, started_at TEXT NOT NULL, ended_at TEXT);
CREATE TABLE IF NOT EXISTS observations (id TEXT PRIMARY KEY, patient_id TEXT NOT NULL, category TEXT NOT NULL, code_json TEXT NOT NULL, value REAL NOT NULL, unit TEXT NOT NULL, reference_range_json TEXT NOT NULL, effective_at TEXT NOT NULL, performer_id TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS conditions (id TEXT PRIMARY KEY, patient_id TEXT NOT NULL, display TEXT NOT NULL, status TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS medications (id TEXT PRIMARY KEY, patient_id TEXT NOT NULL, display TEXT NOT NULL, dose TEXT NOT NULL, route TEXT NOT NULL, status TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS notes (id TEXT PRIMARY KEY, patient_id TEXT NOT NULL, author_id TEXT NOT NULL, type TEXT NOT NULL, text TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, patient_id TEXT NOT NULL, label TEXT NOT NULL, completed INTEGER NOT NULL, completed_by TEXT, completed_at TEXT);
