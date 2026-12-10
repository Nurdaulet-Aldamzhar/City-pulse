import { Injectable } from '@nestjs/common';
import { CATEGORIES } from '../common/categories';
import { AlertDto, CategoryId } from '../common/types';
import { HOUR } from '../common/util';
import { AppConfigService } from '../core/app-config.service';
import { DatabaseService } from '../core/database.service';

export interface AlertOptions {
  windowHours?: number;
  baselineDays?: number;
  minCount?: number;
  alpha?: number;
}

function logFactorial(k: number): number {
  let s = 0;
  for (let i = 2; i <= k; i++) s += Math.log(i);
  return s;
}

/** P(X >= k) для распределения Пуассона со средним lambda. Суммируем хвост напрямую, без потери точности. */
export function poissonSurvival(k: number, lambda: number): number {
  if (k <= 0) return 1;
  if (lambda <= 0) return 0;
  let term = Math.exp(-lambda + k * Math.log(lambda) - logFactorial(k));
  let sum = 0;
  for (let i = k; i < k + 500; i++) {
    sum += term;
    term *= lambda / (i + 1);
    if (term < sum * 1e-15) break;
  }
  return Math.min(1, sum);
}

@Injectable()
export class AlertsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly config: AppConfigService,
  ) {}

  /**
   * Находит нарастающие проблемы: пары «категория + район», где за последние windowHours
   * обращений заметно больше, чем обычно.
   *
   * Обычный уровень берём из истории за baselineDays (без самого окна). Всплеском считаем случай,
   * когда вероятность набрать столько обращений случайно (по Пуассону) меньше alpha
   * и обращений не меньше minCount. Пороги можно менять через opts.
   */
  detect(now = Date.now(), opts: AlertOptions = {}): AlertDto[] {
    const windowHours = opts.windowHours ?? 6;
    const baselineDays = opts.baselineDays ?? 7;
    const minCount = opts.minCount ?? 5;
    const alpha = opts.alpha ?? 1e-3;
    const minExpected = 0.5;

    const winStart = now - windowHours * HOUR;
    const baseStart = now - baselineDays * 24 * HOUR;
    const baseHours = baselineDays * 24 - windowHours;

    const q = `SELECT category, district_id, COUNT(*) AS n FROM complaints
                WHERE created_at > ? AND created_at <= ? AND district_id IS NOT NULL AND category != 'other'
                GROUP BY category, district_id`;
    type Row = { category: CategoryId; district_id: string; n: number };
    const win = this.db.all<Row>(q, winStart, now);
    const base = new Map(this.db.all<Row>(q, baseStart, winStart).map((r) => [r.category + '|' + r.district_id, r.n]));

    const alerts: AlertDto[] = [];
    for (const row of win) {
      if (row.n < minCount) continue;
      const key = row.category + '|' + row.district_id;
      const expected = Math.max(minExpected, ((base.get(key) ?? 0) / baseHours) * windowHours);
      const p = poissonSurvival(row.n, expected);
      if (p >= alpha) continue;

      const times = this.db.all<{ created_at: number }>(
        'SELECT created_at FROM complaints WHERE category = ? AND district_id = ? AND created_at > ? AND created_at <= ?',
        row.category, row.district_id, winStart, now,
      );
      const series = new Array<number>(windowHours).fill(0);
      for (const t of times) series[Math.min(windowHours - 1, Math.floor((t.created_at - winStart) / HOUR))]++;

      const cluster = this.db.get<{ id: number }>(
        'SELECT id FROM clusters WHERE category = ? AND district_id = ? ORDER BY last_at DESC LIMIT 1',
        row.category, row.district_id,
      );

      const cat = CATEGORIES[row.category];
      const district = this.config.byId.get(row.district_id)!;
      alerts.push({
        category: row.category,
        categoryLabel: cat.ru,
        district: { id: district.id, name: district.name },
        count: row.n,
        expected: Math.round(expected * 100) / 100,
        probability: p,
        severity: p < 1e-6 ? 'high' : 'medium',
        windowHours,
        since: winStart,
        series,
        clusterId: cluster ? cluster.id : null,
        messageEn: `Emerging issue detected: ${row.n} complaints about ${cat.en.toLowerCase()} in ${district.name} during the last ${windowHours} hours.`,
        messageRu: `Выявлена нарастающая проблема: ${row.n} обращений ${cat.about} ${district.where || 'в районе ' + district.name} за последние ${windowHours} ч.`,
      });
    }
    alerts.sort((a, b) => a.probability - b.probability);
    return alerts;
  }
}
