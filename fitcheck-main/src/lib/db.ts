import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

// ─── Local SQLite database ───────────────────────────────────────────────────
// Single file on the user's machine. Holds the resume, persona, and analyses.
// Never leaves the machine except when fields are sent to the LLM during analysis.

const DB_PATH = process.env.DATABASE_PATH || "./data/fitcheck.db";

let _db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (_db) return _db;

  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  migrate(db);
  _db = db;
  return db;
}

function migrate(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS profile (
      id          INTEGER PRIMARY KEY CHECK (id = 1),
      resume_text TEXT NOT NULL DEFAULT '',
      file_name   TEXT,
      updated_at  TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS persona (
      id            INTEGER PRIMARY KEY CHECK (id = 1),
      roles_wanted  TEXT NOT NULL DEFAULT '',
      worker_type   TEXT NOT NULL DEFAULT '',
      target_titles TEXT NOT NULL DEFAULT '',
      constraints   TEXT NOT NULL DEFAULT '',
      updated_at    TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS analysis (
      id                 INTEGER PRIMARY KEY AUTOINCREMENT,
      job_title          TEXT NOT NULL DEFAULT '',
      company            TEXT NOT NULL DEFAULT '',
      jd_text            TEXT NOT NULL,
      source_url         TEXT,
      extraction_json    TEXT NOT NULL,
      fit_score          INTEGER NOT NULL,
      must_have_coverage INTEGER NOT NULL,
      report_json        TEXT NOT NULL,
      suggestions_json   TEXT,
      rewrite_text       TEXT,
      cover_letter_text  TEXT,
      status             TEXT NOT NULL DEFAULT 'saved',
      created_at         TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS company_research (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      analysis_id INTEGER NOT NULL REFERENCES analysis(id) ON DELETE CASCADE,
      summary     TEXT NOT NULL,
      talking_points_json TEXT NOT NULL,
      sources_json TEXT NOT NULL,
      created_at  TEXT NOT NULL
    );
  `);
}

export function nowIso(): string {
  return new Date().toISOString();
}
