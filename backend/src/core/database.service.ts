import { Injectable, OnModuleDestroy } from '@nestjs/common';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { AppConfigService } from './app-config.service';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS clusters (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  category    TEXT    NOT NULL,
  district_id TEXT,
  title       TEXT    NOT NULL,
  urgency     INTEGER NOT NULL DEFAULT 1,
  status      TEXT    NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','resolved')),
  first_at    INTEGER NOT NULL,
  last_at     INTEGER NOT NULL,
  count       INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS complaints (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  text            TEXT    NOT NULL,
  address         TEXT,
  addr_key        TEXT    NOT NULL DEFAULT '',
  category        TEXT    NOT NULL,
  confidence      REAL    NOT NULL,
  district_id     TEXT,
  urgency         INTEGER NOT NULL,
  urgency_reasons TEXT    NOT NULL DEFAULT '[]',
  cluster_id      INTEGER NOT NULL REFERENCES clusters(id),
  sig             TEXT    NOT NULL,
  x               REAL,
  y               REAL,
    lat             REAL,
  lng             REAL,
  created_at      INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_complaints_time     ON complaints (created_at);
CREATE INDEX IF NOT EXISTS idx_complaints_cat_dist ON complaints (category, district_id, created_at);
CREATE INDEX IF NOT EXISTS idx_complaints_cluster  ON complaints (cluster_id);
CREATE INDEX IF NOT EXISTS idx_clusters_cat_dist   ON clusters (category, district_id, last_at);
`;

export type SqlParam = string | number | null;

/**
 * Тонкая обёртка над встроенным SQLite (node:sqlite, Node 22.13+).
 * Никаких нативных зависимостей: npm install работает одинаково на Windows, macOS и Linux.
 * Чтобы перейти на PostgreSQL, замените этот сервис: остальной код видит только all/get/run/transaction.
 */
@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly db: DatabaseSync;

  constructor(config: AppConfigService) {
    if (config.dbPath !== ':memory:') fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
    this.db = new DatabaseSync(config.dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec(SCHEMA);
  }

  all<T>(sql: string, ...params: SqlParam[]): T[] {
    return this.db.prepare(sql).all(...params) as unknown as T[];
  }

  get<T>(sql: string, ...params: SqlParam[]): T | undefined {
    return this.db.prepare(sql).get(...params) as unknown as T | undefined;
  }

  run(sql: string, ...params: SqlParam[]): { changes: number; lastInsertRowid: number } {
    const r = this.db.prepare(sql).run(...params);
    return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) };
  }

  /** Выполняет fn в транзакции: при ошибке все изменения откатываются. */
  transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  onModuleDestroy(): void {
    this.db.close();
  }
}
