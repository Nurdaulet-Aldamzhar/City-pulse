import { Injectable, OnModuleDestroy } from "@nestjs/common";
import * as fs from "node:fs";
import * as path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { AppConfigService } from "./app-config.service";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS clusters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL,
  district_id TEXT,
  title TEXT NOT NULL,
  urgency INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open','in_progress','resolved')),
  first_at INTEGER NOT NULL,
  last_at INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS complaints (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL,
  address TEXT,
  addr_key TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL,
  confidence REAL NOT NULL,
  district_id TEXT,
  urgency INTEGER NOT NULL,
  urgency_reasons TEXT NOT NULL DEFAULT '[]',
  cluster_id INTEGER NOT NULL REFERENCES clusters(id),
  sig TEXT NOT NULL,
  x REAL,
  y REAL,
  lat REAL,
  lng REAL,
  created_at INTEGER NOT NULL,
  user_id INTEGER REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'submitted'
);

CREATE TABLE IF NOT EXISTS complaint_photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  filename TEXT UNIQUE,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS complaint_status_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  comment TEXT,
  changed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  complaint_id INTEGER UNIQUE REFERENCES complaints(id) ON DELETE SET NULL,
  resolution_rating INTEGER CHECK (resolution_rating BETWEEN 1 AND 5),
  speed_rating INTEGER CHECK (speed_rating BETWEEN 1 AND 5),
  usability_rating INTEGER CHECK (usability_rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  complaint_id INTEGER REFERENCES complaints(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_complaints_time
  ON complaints(created_at);
CREATE INDEX IF NOT EXISTS idx_complaints_cat_dist
  ON complaints(category, district_id, created_at);
CREATE INDEX IF NOT EXISTS idx_complaints_cluster
  ON complaints(cluster_id);
CREATE INDEX IF NOT EXISTS idx_clusters_cat_dist
  ON clusters(category, district_id, last_at);
CREATE INDEX IF NOT EXISTS idx_complaint_photos
  ON complaint_photos(complaint_id);
CREATE INDEX IF NOT EXISTS idx_status_history
  ON complaint_status_history(complaint_id, created_at);
CREATE INDEX IF NOT EXISTS idx_notifications_user
  ON notifications(user_id, created_at);
`;

export type SqlParam = string | number | null;

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly db: DatabaseSync;

  constructor(config: AppConfigService) {
    if (config.dbPath !== ":memory:") {
      fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
    }

    this.db = new DatabaseSync(config.dbPath);
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec("PRAGMA foreign_keys = ON;");
    this.db.exec(SCHEMA);

    this.runMigrations();

    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_complaints_user
      ON complaints(user_id, created_at);
    `);
  }

  private runMigrations(): void {
    const columns = this.db
      .prepare("PRAGMA table_info(complaints)")
      .all() as Array<{ name: string }>;

    const existing = new Set(columns.map((column) => column.name));

    if (!existing.has("user_id")) {
      this.db.exec(
        "ALTER TABLE complaints ADD COLUMN user_id INTEGER REFERENCES users(id)",
      );
    }

    if (!existing.has("geo_source")) {
      this.db.exec("ALTER TABLE complaints ADD COLUMN geo_source TEXT");
    }

    if (!existing.has("ai_insight")) {
      this.db.exec("ALTER TABLE complaints ADD COLUMN ai_insight TEXT");
    }

    if (!existing.has("status")) {
      this.db.exec(
        "ALTER TABLE complaints ADD COLUMN status TEXT NOT NULL DEFAULT 'submitted'",
      );
    }

    const clusterColumns = new Set(
      (
        this.db.prepare("PRAGMA table_info(clusters)").all() as Array<{
          name: string;
        }>
      ).map((column) => column.name),
    );

    if (!clusterColumns.has("resolved_at")) {
      this.db.exec("ALTER TABLE clusters ADD COLUMN resolved_at INTEGER");
      // Для уже решённых инцидентов берём время последнего обращения как приближение.
      this.db.exec(
        "UPDATE clusters SET resolved_at = last_at WHERE status = 'resolved'",
      );
    }
  }

  all<T>(sql: string, ...params: SqlParam[]): T[] {
    return this.db.prepare(sql).all(...params) as T[];
  }

  get<T>(sql: string, ...params: SqlParam[]): T | undefined {
    return this.db.prepare(sql).get(...params) as T | undefined;
  }

  run(
    sql: string,
    ...params: SqlParam[]
  ): {
    changes: number;
    lastInsertRowid: number;
  } {
    const result = this.db.prepare(sql).run(...params);

    return {
      changes: Number(result.changes),
      lastInsertRowid: Number(result.lastInsertRowid),
    };
  }

  transaction<T>(fn: () => T): T {
    this.db.exec("BEGIN");

    try {
      const result = fn();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  onModuleDestroy(): void {
    this.db.close();
  }
}