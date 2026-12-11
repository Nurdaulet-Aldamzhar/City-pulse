import { Injectable, NotFoundException } from '@nestjs/common';
import { CATEGORIES, CLUSTER_STATUSES, URGENCY_LABELS, isCategory } from '../common/categories';
import { ClusterDto, ClusterRow, ClusterStatus } from '../common/types';
import { HOUR, clampHours, clampInt } from '../common/util';
import { AppConfigService } from '../core/app-config.service';
import { DatabaseService } from '../core/database.service';

export interface ListClustersQuery {
  hours?: string;
  status?: string;
  category?: string;
  limit?: string;
}

@Injectable()
export class ClustersService {
  constructor(
    private readonly db: DatabaseService,
    private readonly config: AppConfigService,
  ) {}

  list(q: ListClustersQuery, now = Date.now()): ClusterDto[] {
    const where = ['last_at <= ?'];
    const args: Array<string | number> = [now];
    if (q.hours) { where.push('last_at >= ?'); args.push(now - clampHours(q.hours) * HOUR); }
    if (q.status && (CLUSTER_STATUSES as readonly string[]).includes(q.status)) { where.push('status = ?'); args.push(q.status); }
    if (isCategory(q.category)) { where.push('category = ?'); args.push(q.category); }
    const limit = clampInt(q.limit, 30, 1, 200);
    const rows = this.db.all<ClusterRow>(
      `SELECT * FROM clusters WHERE ${where.join(' AND ')}
        ORDER BY (status = 'resolved') ASC, urgency DESC, count DESC, last_at DESC LIMIT ?`,
      ...args, limit,
    );
    return rows.map((k) => ({
      id: k.id,
      title: k.title,
      category: k.category,
      categoryLabel: (CATEGORIES[k.category] ?? CATEGORIES.other).ru,
      district: this.config.districtRef(k.district_id),
      urgency: k.urgency,
      urgencyLabel: URGENCY_LABELS[k.urgency],
      status: k.status,
      count: k.count,
      firstAt: k.first_at,
      lastAt: k.last_at,
    }));
  }

  /**
   * Меняет статус и запоминает момент решения (resolved_at), по нему считаются сроки.
   * Возвращает прежний статус, чтобы вызывающий мог записать переход в журнал.
   */
  setStatus(id: number, status: ClusterStatus): ClusterStatus {
    const prev = this.db.get<{ status: ClusterStatus }>('SELECT status FROM clusters WHERE id = ?', id);
    if (!prev) throw new NotFoundException('Инцидент не найден');
    if (prev.status === status) return prev.status;

    this.db.run(
      'UPDATE clusters SET status = ?, resolved_at = ? WHERE id = ?',
      status,
      status === 'resolved' ? Date.now() : null,
      id,
    );
    return prev.status;
  }

  getStatus(id: number): ClusterStatus {
    const row = this.db.get<{ status: ClusterStatus }>('SELECT status FROM clusters WHERE id = ?', id);
    if (!row) throw new NotFoundException('Инцидент не найден');
    return row.status;
  }
}