import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CATEGORIES } from '../common/categories';
import { CategoryId, ClusterRow } from '../common/types';
import { HOUR, clampHours } from '../common/util';
import { AppConfigService } from '../core/app-config.service';
import { DatabaseService } from '../core/database.service';

export interface SlaGroup {
  id: string;
  name: string;
  resolved: number;
  avgHours: number | null;
  active: number;
  overdue: number;
}

export interface OverdueIncident {
  id: number;
  title: string;
  category: CategoryId;
  categoryLabel: string;
  district: { id: string; name: string } | null;
  urgency: number;
  status: string;
  count: number;
  ageHours: number;
  slaHours: number;
  overdueHours: number;
}

export interface SlaReport {
  hours: number;
  /** Нормативные сроки решения по срочности, в часах. */
  sla: { high: number; medium: number; low: number };
  summary: {
    resolved: number;
    avgResolveHours: number | null;
    medianResolveHours: number | null;
    /** Доля решённых в срок, 0–100. */
    withinSlaPercent: number | null;
    active: number;
    overdue: number;
  };
  byDistrict: SlaGroup[];
  byCategory: SlaGroup[];
  overdue: OverdueIncident[];
}

interface ResolvedRow {
  id: number;
  category: CategoryId;
  district_id: string | null;
  urgency: number;
  first_at: number;
  done_at: number;
}

interface Bucket {
  name: string;
  durations: number[];
  active: number;
  overdue: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

function envHours(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

@Injectable()
export class SlaService {
  private readonly sla: { high: number; medium: number; low: number };

  constructor(
    private readonly db: DatabaseService,
    private readonly config: AppConfigService,
    env: ConfigService,
  ) {
    // Сроки можно поменять в .env: SLA_HOURS_HIGH, SLA_HOURS_MEDIUM, SLA_HOURS_LOW.
    this.sla = {
      high: envHours(env.get<string>('SLA_HOURS_HIGH'), 24),
      medium: envHours(env.get<string>('SLA_HOURS_MEDIUM'), 72),
      low: envHours(env.get<string>('SLA_HOURS_LOW'), 168),
    };
  }

  private slaFor(urgency: number): number {
    return urgency >= 3 ? this.sla.high : urgency === 2 ? this.sla.medium : this.sla.low;
  }

  report(params: { hours?: string }, now = Date.now()): SlaReport {
    const hours = clampHours(params.hours, 720);
    const since = now - hours * HOUR;

    // Для старых записей без resolved_at берём last_at.
    const resolved = this.db.all<ResolvedRow>(
      `SELECT id, category, district_id, urgency, first_at,
              COALESCE(resolved_at, last_at) AS done_at
         FROM clusters
        WHERE status = 'resolved'
          AND COALESCE(resolved_at, last_at) >= ?
          AND COALESCE(resolved_at, last_at) <= ?`,
      since, now,
    );
    const active = this.db.all<ClusterRow>("SELECT * FROM clusters WHERE status != 'resolved'");

    const durations: number[] = [];
    let withinSla = 0;
    const districts = new Map<string, Bucket>();
    const categories = new Map<string, Bucket>();

    const bucket = (map: Map<string, Bucket>, id: string, name: string): Bucket => {
      let b = map.get(id);
      if (!b) { b = { name, durations: [], active: 0, overdue: 0 }; map.set(id, b); }
      return b;
    };
    const districtBucket = (districtId: string | null) =>
      bucket(
        districts,
        districtId ?? 'none',
        districtId ? (this.config.districtRef(districtId)?.name ?? districtId) : 'Район не определён',
      );
    const categoryBucket = (category: CategoryId) =>
      bucket(categories, category, (CATEGORIES[category] ?? CATEGORIES.other).ru);

    for (const r of resolved) {
      const d = Math.max(0, (r.done_at - r.first_at) / HOUR);
      durations.push(d);
      if (d <= this.slaFor(r.urgency)) withinSla++;
      districtBucket(r.district_id).durations.push(d);
      categoryBucket(r.category).durations.push(d);
    }

    const overdue: OverdueIncident[] = [];
    for (const k of active) {
      const ageHours = Math.max(0, (now - k.first_at) / HOUR);
      const slaHours = this.slaFor(k.urgency);
      const db = districtBucket(k.district_id);
      const cb = categoryBucket(k.category);
      db.active++;
      cb.active++;
      if (ageHours > slaHours) {
        db.overdue++;
        cb.overdue++;
        overdue.push({
          id: k.id,
          title: k.title,
          category: k.category,
          categoryLabel: (CATEGORIES[k.category] ?? CATEGORIES.other).ru,
          district: this.config.districtRef(k.district_id),
          urgency: k.urgency,
          status: k.status,
          count: k.count,
          ageHours: round1(ageHours),
          slaHours,
          overdueHours: round1(ageHours - slaHours),
        });
      }
    }
    overdue.sort((a, b) => b.overdueHours - a.overdueHours);

    const toGroups = (map: Map<string, Bucket>): SlaGroup[] =>
      [...map.entries()]
        .map(([id, b]) => ({
          id,
          name: b.name,
          resolved: b.durations.length,
          avgHours: b.durations.length ? round1(avg(b.durations)) : null,
          active: b.active,
          overdue: b.overdue,
        }))
        .sort((a, b) => b.overdue - a.overdue || (b.avgHours ?? 0) - (a.avgHours ?? 0));

    return {
      hours,
      sla: this.sla,
      summary: {
        resolved: resolved.length,
        avgResolveHours: durations.length ? round1(avg(durations)) : null,
        medianResolveHours: durations.length ? round1(median(durations)) : null,
        withinSlaPercent: resolved.length ? Math.round((withinSla / resolved.length) * 100) : null,
        active: active.length,
        overdue: overdue.length,
      },
      byDistrict: toGroups(districts),
      byCategory: toGroups(categories),
      overdue: overdue.slice(0, 50),
    };
  }
}

function avg(xs: number[]): number {
  return xs.reduce((s, x) => s + x, 0) / xs.length;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}