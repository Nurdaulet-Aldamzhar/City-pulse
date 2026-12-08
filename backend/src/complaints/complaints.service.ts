
import { Injectable } from '@nestjs/common';
import { AREA_WIDE, CATEGORIES, URGENCY_LABELS, isCategory } from '../common/categories';
import { Analysis, ComplaintDto, ComplaintRow, IngestResult } from '../common/types';
import { HOUR, clampHours, clampInt, placeInPolygon } from '../common/util';
import { AppConfigService } from '../core/app-config.service';
import { DatabaseService } from '../core/database.service';
import { GeocoderService } from '../core/geocoder.service';
import { similarity } from '../nlp/analyzer';
import { NlpService } from '../nlp/nlp.service';

const MATCH_WINDOW_MS = 72 * HOUR; // с какими обращениями сравниваем
const AREA_WINDOW_MS = 24 * HOUR; // окно для «районных» проблем, например отопления

export interface ListComplaintsQuery {
  hours?: string;
  category?: string;
  district?: string;
  cluster?: string;
  limit?: string;
  offset?: string;
}

@Injectable()
export class ComplaintsService {
    constructor(
    private readonly db: DatabaseService,
    private readonly config: AppConfigService,
    private readonly nlp: NlpService,
    private readonly geocoder: GeocoderService,
  ) {}

  /**
   * Принимает обращение: разбирает текст, находит или создаёт инцидент, сохраняет.
   * @param now время обращения в мс. В бою это Date.now(), сидер подставляет прошлое время.
   */
  ingest(input: { text: string; address?: string }, now = Date.now()): IngestResult {
    const text = input.text.trim();
    const address = (input.address ?? '').trim();
    const a = this.nlp.analyze(text, address);

    return this.db.transaction(() => {
      let clusterId = this.findCluster(a, now);
      const merged = clusterId !== null;

      if (clusterId === null) {
        clusterId = this.db.run(
          `INSERT INTO clusters (category, district_id, title, urgency, status, first_at, last_at, count)
           VALUES (?, ?, ?, ?, 'open', ?, ?, 0)`,
          a.category, a.district, text.slice(0, 140), a.urgency, now, now,
        ).lastInsertRowid;
      }

      const id = this.db.run(
        `INSERT INTO complaints
           (text, address, addr_key, category, confidence, district_id, urgency, urgency_reasons,
            cluster_id, sig, x, y, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)`,
        text, address || null, a.addrKey, a.category, a.confidence, a.district, a.urgency,
        JSON.stringify(a.urgencyReasons), clusterId, JSON.stringify(a.sig), now,
      ).lastInsertRowid;

      if (a.district) {
        const [x, y] = placeInPolygon(id, this.config.byId.get(a.district)!.polygon);
        this.db.run('UPDATE complaints SET x = ?, y = ? WHERE id = ?', x, y, id);
      }

      const k = this.db.get<{ count: number; urgency: number; last_at: number }>(
        'SELECT count, urgency, last_at FROM clusters WHERE id = ?', clusterId,
      )!;
      const count = k.count + 1;
      let urg = Math.max(k.urgency, a.urgency);
      if (count >= 5) urg = 3;
      else if (count >= 2) urg = Math.max(urg, 2);
      this.db.run(
        'UPDATE clusters SET count = ?, urgency = ?, last_at = ?, district_id = COALESCE(district_id, ?) WHERE id = ?',
        count, urg, Math.max(k.last_at, now), a.district, clusterId,
      );

      return {
        id,
        address: address || null,
        category: a.category,
        categoryLabel: CATEGORIES[a.category].ru,
        confidence: a.confidence,
        district: this.config.districtRef(a.district),
        urgency: a.urgency,
        urgencyLabel: URGENCY_LABELS[a.urgency],
        urgencyReasons: a.urgencyReasons,
        clusterId,
        clusterCount: count,
        clusterUrgency: urg,
        merged,
        createdAt: now,
      };
    });
  }
  
  /** Определяет координаты по адресу уже после ответа жителю. Возвращает true, если нашлись. */
  async locate(id: number, address?: string): Promise<boolean> {
    if (!address?.trim()) return false;
    const point = await this.geocoder.find(address);
    if (!point) return false;
    this.db.run('UPDATE complaints SET lat = ?, lng = ? WHERE id = ?', point.lat, point.lng, id);
    return true;
  }

  /**
   * Ищет инцидент, к которому относится новое обращение.
   *
   * Локальные проблемы (фонарь, яма, мусор): тот же район, та же улица и дом, если адреса известны,
   * и достаточная близость текстов. Районные проблемы (отопление): достаточно той же категории,
   * того же района и последних 24 часов.
   */
  private findCluster(a: Analysis, now: number): number | null {
    const rows = this.db.all<{ cluster_id: number; sig: string; district_id: string | null; addr_key: string }>(
      `SELECT c.cluster_id, c.sig, c.district_id, c.addr_key
         FROM complaints c JOIN clusters k ON k.id = c.cluster_id
        WHERE c.category = ? AND c.created_at >= ? AND c.created_at <= ? AND k.status != 'resolved'
        ORDER BY c.created_at DESC LIMIT 400`,
      a.category, now - MATCH_WINDOW_MS, now,
    );

    const [ns, nh] = a.addrKey.split('|');
    let best: { id: number; sim: number } | null = null;
    for (const row of rows) {
      if (a.district && row.district_id && a.district !== row.district_id) continue;
      const [rs, rh] = (row.addr_key || '|').split('|');
      let need = 0.6;
      if (ns && rs) {
        if (ns !== rs) continue;
        if (nh && rh && nh !== rh) continue;
        need = 0.34;
      } else if (!a.district && !row.district_id) {
        need = 0.7;
      }
      const { sim, shared } = similarity(a.sig, JSON.parse(row.sig) as string[]);
      if (shared >= 2 && sim >= need && (!best || sim > best.sim)) best = { id: row.cluster_id, sim };
    }
    if (best) return best.id;

    if (AREA_WIDE.has(a.category) && a.district) {
      const k = this.db.get<{ id: number }>(
        `SELECT id FROM clusters
          WHERE category = ? AND district_id = ? AND status != 'resolved'
            AND last_at >= ? AND last_at <= ?
          ORDER BY last_at DESC LIMIT 1`,
        a.category, a.district, now - AREA_WINDOW_MS, now,
      );
      if (k) return k.id;
    }
    return null;
  }

  list(q: ListComplaintsQuery, now = Date.now()): ComplaintDto[] {
    const where = ['created_at <= ?'];
    const args: Array<string | number> = [now];
    if (q.hours) { where.push('created_at >= ?'); args.push(now - clampHours(q.hours) * HOUR); }
    if (isCategory(q.category)) { where.push('category = ?'); args.push(q.category); }
    if (q.district) { where.push('district_id = ?'); args.push(q.district); }
    if (q.cluster) { where.push('cluster_id = ?'); args.push(clampInt(q.cluster, 0, 0, 1e9)); }
    const limit = clampInt(q.limit, 50, 1, 200);
    const offset = clampInt(q.offset, 0, 0, 1e9);
    const rows = this.db.all<ComplaintRow>(
      `SELECT * FROM complaints WHERE ${where.join(' AND ')} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
      ...args, limit, offset,
    );
    return rows.map((r) => this.toDto(r));
  }

  isEmpty(): boolean {
    return this.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM complaints')!.n === 0;
  }

  private toDto(r: ComplaintRow): ComplaintDto {
    return {
      id: r.id,
      text: r.text,
      address: r.address,
      category: r.category,
      categoryLabel: (CATEGORIES[r.category] ?? CATEGORIES.other).ru,
      confidence: r.confidence,
      district: this.config.districtRef(r.district_id),
      urgency: r.urgency,
      urgencyLabel: URGENCY_LABELS[r.urgency],
      urgencyReasons: JSON.parse(r.urgency_reasons || '[]') as string[],
      clusterId: r.cluster_id,
      createdAt: r.created_at,
    };
  }
}
