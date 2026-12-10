import { Injectable } from "@nestjs/common";
import { CATEGORY_IDS } from "../common/categories";
import { CategoryId, ClusterStatus } from "../common/types";
import { HOUR, clampHours } from "../common/util";
import { AppConfigService } from "../core/app-config.service";
import { DatabaseService } from "../core/database.service";

type ByCategory = Record<CategoryId, number>;

const emptyByCategory = (): ByCategory =>
  Object.fromEntries(
    CATEGORY_IDS.map((category) => [category, 0]),
  ) as ByCategory;

export interface StatsDto {
  hours: number;
  total: number;
  byCategory: ByCategory;
  districts: Array<{
    id: string;
    name: string;
    total: number;
    byCategory: ByCategory;
  }>;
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
  approx: boolean;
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

    for (const row of this.db.all<{ category: CategoryId; n: number }>(
      "SELECT category, COUNT(*) AS n FROM complaints WHERE created_at >= ? AND created_at <= ? GROUP BY category",
      since,
      now,
    )) {
      byCategory[row.category] = row.n;
    }

    const total = Object.values(byCategory).reduce(
      (sum, count) => sum + count,
      0,
    );

    const districts = this.config.districts.map((district) => ({
      id: district.id,
      name: district.name,
      total: 0,
      byCategory: emptyByCategory(),
    }));

    const districtIndex = new Map(
      districts.map((district) => [district.id, district]),
    );
    let noDistrict = 0;

    for (const row of this.db.all<{
      district_id: string | null;
      category: CategoryId;
      n: number;
    }>(
      "SELECT district_id, category, COUNT(*) AS n FROM complaints WHERE created_at >= ? AND created_at <= ? GROUP BY district_id, category",
      since,
      now,
    )) {
      const district = row.district_id
        ? districtIndex.get(row.district_id)
        : undefined;

      if (district) {
        district.byCategory[row.category] = row.n;
        district.total += row.n;
      } else {
        noDistrict += row.n;
      }
    }

    const status: Record<ClusterStatus, number> = {
      open: 0,
      in_progress: 0,
      resolved: 0,
    };

    for (const row of this.db.all<{ status: ClusterStatus; n: number }>(
      "SELECT status, COUNT(*) AS n FROM clusters WHERE last_at >= ? AND last_at <= ? GROUP BY status",
      since,
      now,
    )) {
      status[row.status] = row.n;
    }

    const distinct = this.db.get<{ n: number }>(
      "SELECT COUNT(DISTINCT cluster_id) AS n FROM complaints WHERE created_at >= ? AND created_at <= ?",
      since,
      now,
    )!.n;

    const last24h = this.db.get<{ n: number }>(
      "SELECT COUNT(*) AS n FROM complaints WHERE created_at >= ? AND created_at <= ?",
      now - 24 * HOUR,
      now,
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

    /** Возвращает на карту все обращения: точные по адресу, остальные по району. */
  mapPoints(params: { hours?: string }, now = Date.now()): MapDto {
    const hours = clampHours(params.hours);
    const since = now - hours * HOUR;
    const [[south, west], [north, east]] = this.config.mapBounds;

    const rows = this.db.all<{
      id: number;
      x: number | null;
      y: number | null;
      lat: number | null;
      lng: number | null;
      geo_source: string | null;
      address: string | null;
      category: CategoryId;
      district_id: string | null;
      urgency: number;
      cluster_id: number;
    }>(
      `SELECT id, x, y, lat, lng, geo_source, address, category, district_id, urgency, cluster_id
       FROM complaints
       WHERE created_at >= ? AND created_at <= ?
       ORDER BY id
       LIMIT 5000`,
      since,
      now,
    );

    let approximate = 0;

    const points = rows.map((row) => {
      let lat = row.lat;
      let lng = row.lng;
      let approx = false;

      if (lat === null || lng === null) {
        approx = true;
        approximate += 1;

        if (row.x !== null && row.y !== null) {
          // Точка внутри своего района (схема 600x420 -> координаты карты).
          lat = north - (row.y / 420) * (north - south);
          lng = west + (row.x / 600) * (east - west);
        } else {
          // Район не определён: ставим рядом с центром города.
          const dx = ((row.id * 37) % 100) / 100 - 0.5;
          const dy = ((row.id * 61) % 100) / 100 - 0.5;
          lat = (south + north) / 2 + dy * (north - south) * 0.3;
          lng = (west + east) / 2 + dx * (east - west) * 0.3;
        }
      } else if (row.geo_source === "ai") {
        // Координаты предложил Gemini: показываем как приблизительные.
        approx = true;
        approximate += 1;
      }

      return {
        id: row.id,
        x: row.x,
        y: row.y,
        lat,
        lng,
        address: row.address,
        category: row.category,
        district: row.district_id,
        urgency: row.urgency,
        clusterId: row.cluster_id,
        approx,
      };
    });

        return { hours, unlocated: approximate, points };
  }
}