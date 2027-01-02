import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pilotDbPath } from "../lib/mode";

/**
 * SQLite is the pilot store. The schema uses plain SQL types and org_id on
 * every tenant table so a later Postgres move can keep the same layout:
 * TEXT ids, INTEGER flags, and JSON claim bodies.
 */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (org_id, email)
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS claims (
  org_id TEXT NOT NULL,
  id TEXT NOT NULL,
  body TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (org_id, id)
);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  claim_id TEXT NOT NULL,
  filename TEXT NOT NULL,
  content_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  stored_path TEXT NOT NULL,
  uploaded_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS evidence (
  org_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  event_type TEXT NOT NULL,
  claim_id TEXT,
  payload TEXT NOT NULL,
  prev_hash TEXT NOT NULL,
  entry_hash TEXT NOT NULL,
  hash_version INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (org_id, seq)
);

CREATE TABLE IF NOT EXISTS letters (
  org_id TEXT NOT NULL,
  claim_id TEXT NOT NULL,
  state TEXT NOT NULL,
  demand_amount TEXT NOT NULL,
  paid_amount TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (org_id, claim_id)
);

CREATE INDEX IF NOT EXISTS documents_claim ON documents (org_id, claim_id);
CREATE INDEX IF NOT EXISTS users_email ON users (email);
`;

let singleton: DatabaseSync | null = null;
let singletonPath: string | null = null;

export function openDatabase(path = pilotDbPath()): DatabaseSync {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec(SCHEMA);
  return db;
}

export function getDatabase(): DatabaseSync {
  const path = pilotDbPath();
  if (!singleton || singletonPath !== path) {
    singleton = openDatabase(path);
    singletonPath = path;
  }
  return singleton;
}

export function resetDatabaseForTests(): void {
  if (singleton) {
    singleton.close();
  }
  singleton = null;
  singletonPath = null;
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`;
}
