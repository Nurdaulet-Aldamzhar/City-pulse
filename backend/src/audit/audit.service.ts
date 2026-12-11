import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { clampInt } from '../common/util';
import { DatabaseService } from '../core/database.service';

/** Достаточно того, что есть у express Request: так сервис не зависит от типов express. */
export interface HasHeaders {
  headers: Record<string, string | string[] | undefined>;
}

export type AuditAction =
  | 'cluster_status'
  | 'reply_sent'
  | 'handoff_sent'
  | 'handoff_recorded'
  | 'handoff_failed';
export type AuditEntity = 'cluster' | 'complaint';

interface AuditRow {
  id: number;
  at: number;
  actor: string;
  action: string;
  entity_type: string;
  entity_id: number | null;
  details: string;
}

export interface AuditEntry {
  id: number;
  at: number;
  actor: string;
  action: string;
  entityType: string;
  entityId: number | null;
  details: Record<string, unknown>;
}

export interface AuditQuery {
  action?: string;
  entity?: string;
  id?: string;
  limit?: string;
  offset?: string;
}

/**
 * Журнал действий администрации: кто, когда и что сделал.
 * Токен администратора общий, поэтому имя берётся из заголовка X-Admin-Name,
 * который заполняет сам сотрудник в панели.
 */
@Injectable()
export class AuditService implements OnModuleInit {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly db: DatabaseService) {}

  onModuleInit(): void {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS admin_audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        at INTEGER NOT NULL,
        actor TEXT NOT NULL,
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id INTEGER,
        details TEXT NOT NULL DEFAULT '{}'
      )
    `);
    this.db.run('CREATE INDEX IF NOT EXISTS idx_audit_at ON admin_audit_log(at DESC, id DESC)');
    this.db.run('CREATE INDEX IF NOT EXISTS idx_audit_entity ON admin_audit_log(entity_type, entity_id)');
  }

  /** Имя сотрудника из заголовка. Фронтенд кодирует его через encodeURIComponent. */
  actorFrom(req?: HasHeaders): string {
    const raw = req?.headers?.['x-admin-name'];
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (!value) return 'администратор';
    let name = value;
    try {
      name = decodeURIComponent(value);
    } catch {
      /* оставляем как есть */
    }
    // eslint-disable-next-line no-control-regex
    name = name.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 60);
    return name || 'администратор';
  }

  /** Запись в журнал никогда не должна ломать само действие, поэтому ошибки только логируем. */
  log(
    req: HasHeaders | undefined,
    action: AuditAction,
    entityType: AuditEntity,
    entityId: number | null,
    details: Record<string, unknown> = {},
  ): void {
    try {
      this.db.run(
        `INSERT INTO admin_audit_log (at, actor, action, entity_type, entity_id, details)
         VALUES (?, ?, ?, ?, ?, ?)`,
        Date.now(),
        this.actorFrom(req),
        action,
        entityType,
        entityId,
        JSON.stringify(details),
      );
    } catch (e) {
      this.logger.warn(`Не удалось записать в журнал: ${(e as Error).message}`);
    }
  }

  list(q: AuditQuery): { total: number; items: AuditEntry[] } {
    const where: string[] = [];
    const args: Array<string | number> = [];
    if (q.action) { where.push('action = ?'); args.push(q.action); }
    if (q.entity) { where.push('entity_type = ?'); args.push(q.entity); }
    if (q.id && Number.isFinite(Number(q.id))) { where.push('entity_id = ?'); args.push(Number(q.id)); }
    const cond = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const limit = clampInt(q.limit, 50, 1, 200);
    const offset = clampInt(q.offset, 0, 0, 100_000);

    const total = this.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM admin_audit_log ${cond}`, ...args)?.n ?? 0;
    const rows = this.db.all<AuditRow>(
      `SELECT * FROM admin_audit_log ${cond} ORDER BY at DESC, id DESC LIMIT ? OFFSET ?`,
      ...args, limit, offset,
    );

    return {
      total,
      items: rows.map((r) => ({
        id: r.id,
        at: r.at,
        actor: r.actor,
        action: r.action,
        entityType: r.entity_type,
        entityId: r.entity_id,
        details: safeJson(r.details),
      })),
    };
  }
}

function safeJson(s: string): Record<string, unknown> {
  try {
    const v = JSON.parse(s);
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}