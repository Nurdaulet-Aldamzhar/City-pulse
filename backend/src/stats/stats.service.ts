import { Injectable } from '@nestjs/common';
import { CATEGORY_IDS } from '../common/categories';
import { CategoryId, ClusterStatus } from '../common/types';
import { HOUR, clampHours } from '../common/util';
import { AppConfigService } from '../core/app-config.service';
import { DatabaseService } from '../core/database.service';

type ByCategory = Record<CategoryId, number>;

const emptyByCategory = (): ByCategory =>
  Object.fromEntries(CATEGORY_IDS.map((c) => [c, 0])) as ByCategory;

export interface StatsDto {
  hours: number;
  total: number;
  byCategory: ByCategory;
  districts: Array<{ id: string; name: string; total: number; byCategory: ByCategory }>;
  noDistrict: number;
  clusters: Record<ClusterStatus, number> & { distinct: number };
  mergedDuplicates: number;
  last24h: number;
}

export interface MapPoint {
  id: number;
  x: number | null;
  y: number | null;
  lat: number | null;
  lng: number | null;
  address: string | null;
  category: CategoryId;
  district: string | null;
  urgency: number;
  clusterId: number;
}

export interface MapDto {
  hours: number;
  unlocated: number;
  points: MapPoint[];
}

@Injectable()
export class StatsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly config: AppConfigService,
  ) {}

  stats(params: { hours?: string }, now = Date.now()): StatsDto {
    const hours = clampHours(params.hours);
    const since = now - hours * HOUR;

    const byCategory = emptyByCategory();
    for (const r of this.db.all<{ category: CategoryId; n: number }>(
      'SELECT category, COUNT(*) AS n FROM complaints WHERE created_at >= ? AND created_at <= ? GROUP BY category',
      since, now,
    )) byCategory[r.category] = r.n;
    const total = Object.values(byCategory).reduce((a, b) => a + b, 0);

    const districts = this.config.districts.map((d) => ({
      id: d.id, name: d.name, total: 0, byCategory: emptyByCategory(),
    }));
    const dIndex = new Map(districts.map((d) => [d.id, d]));
    let noDistrict = 0;
    for (const r of this.db.all<{ district_id: string | null; category: CategoryId; n: number }>(
      'SELECT district_id, category, COUNT(*) AS n FROM complaints WHERE created_at >= ? AND created_at <= ? GROUP BY district_id, category',
      since, now,
    )) {
      const d = r.district_id ? dIndex.get(r.district_id) : undefined;
      if (d) { d.byCategory[r.category] = r.n; d.total += r.n; } else noDistrict += r.n;
    }

    const status: Record<ClusterStatus, number> = { open: 0, in_progress: 0, resolved: 0 };
    for (const r of this.db.all<{ status: ClusterStatus; n: number }>(
      'SELECT status, COUNT(*) AS n FROM clusters WHERE last_at >= ? AND last_at <= ? GROUP BY status',
      since, now,
    )) status[r.status] = r.n;

    const distinct = this.db.get<{ n: number }>(
      'SELECT COUNT(DISTINCT cluster_id) AS n FROM complaints WHERE created_at >= ? AND created_at <= ?',
      since, now,
    )!.n;
    const last24h = this.db.get<{ n: number }>(
      'SELECT COUNT(*) AS n FROM complaints WHERE created_at >= ? AND created_at <= ?',
      now - 24 * HOUR, now,
    )!.n;

    return {
      hours,
      total,
      byCategory,
      districts,
      noDistrict,
      clusters: { ...status, distinct },
      mergedDuplicates: Math.max(0, total - distinct),
      last24h,
    };
  }

    mapPoints(params: { hours?: string }, now = Date.now()): MapDto {
    const hours = clampHours(params.hours);
    const since = now - hours * HOUR;
    const rows = this.db.all<{
      id: number; x: number | null; y: number | null; lat: number | null; lng: number | null;
      address: string | null; category: CategoryId; district_id: string | null; urgency: number; cluster_id: number;
    }>(
      `SELECT id, x, y, lat, lng, address, category, district_id, urgency, cluster_id FROM complaints
        WHERE (x IS NOT NULL OR lat IS NOT NULL) AND created_at >= ? AND created_at <= ? ORDER BY id LIMIT 5000`,
      since, now,
    );
    const unlocated = this.db.get<{ n: number }>(
      'SELECT COUNT(*) AS n FROM complaints WHERE x IS NULL AND lat IS NULL AND created_at >= ? AND created_at <= ?',
      since, now,
    )!.n;
    return {
      hours,
      unlocated,
      points: rows.map((r) => ({
        id: r.id, x: r.x, y: r.y, lat: r.lat, lng: r.lng, address: r.address,
        category: r.category, district: r.district_id, urgency: r.urgency, clusterId: r.cluster_id,
      })),
    };
  }