import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { HOUR, mulberry32 } from '../common/util';
import { AppConfigService } from '../core/app-config.service';
import { ComplaintsService } from '../complaints/complaints.service';
import {
  BURST_BY_HOUR, COUNTS, HEATING_BACKGROUND, HEATING_BACKGROUND_IN_X, SeedCategory, TEMPLATES, WEIGHTS,
} from './seed.templates';

const DAY = 24 * HOUR;

export interface SeedResult {
  created: number;
  byCategory: Record<string, number>;
  /** Сколько обращений разбор отнёс не к той категории, из которой взят шаблон. Должно быть 0. */
  mismatches: number;
}

@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private readonly log = new Logger(SeedService.name);

  constructor(
    private readonly complaints: ComplaintsService,
    private readonly config: AppConfigService,
  ) {}

  /** При SEED_DEMO=1 заполняет пустую базу демо-данными. */
  onApplicationBootstrap(): void {
    if (this.config.seedDemo && this.complaints.isEmpty()) {
      const r = this.run();
      this.log.log(`Демо-данные созданы: ${r.created} обращений`);
    }
  }

  /**
   * Генерирует 383 обращения за 7 дней и всплеск отопления в районе X за последние 6 часов.
   * Время считается от `now`, поэтому демо всегда выглядит свежим.
   */
  run(now = Date.now()): SeedResult {
    const rnd = mulberry32(2026);
    const pick = <T>(arr: T[]): T => arr[Math.floor(rnd() * arr.length)];
    const pickWeighted = (w: Record<string, number>): string => {
      const entries = Object.entries(w);
      let r = rnd() * entries.reduce((s, [, v]) => s + v, 0);
      for (const [k, v] of entries) {
        r -= v;
        if (r <= 0) return k;
      }
      return entries[0][0];
    };
    const address = (districtId: string) => {
      const streets = this.config.byId.get(districtId)!.streets;
      return `ул. ${pick(streets)} ${1 + Math.floor(rnd() * 60)}`;
    };

    // Несколько «горячих» адресов на категорию, чтобы в данных были повторные обращения об одном и том же.
    const hotspots = {} as Record<SeedCategory, Array<{ district: string; address: string }>>;
    for (const cat of Object.keys(TEMPLATES) as SeedCategory[]) {
      hotspots[cat] = Array.from({ length: 5 }, () => {
        const d = pickWeighted(WEIGHTS[cat]);
        return { district: d, address: address(d) };
      });
    }

    const items: Array<{ cat: SeedCategory; at: number; text: string; address: string }> = [];
    const backgroundTime = (fromAgo: number, toAgo: number) => now - toAgo - rnd() * (fromAgo - toAgo);

    const addBackground = (cat: SeedCategory, n: number, districtOverride: string | null, fromAgo: number, toAgo: number) => {
      for (let i = 0; i < n; i++) {
        let district = districtOverride ?? pickWeighted(WEIGHTS[cat]);
        let addr: string | null = null;
        if (!districtOverride && rnd() < 0.25) {
          const h = pick(hotspots[cat]);
          district = h.district;
          addr = h.address;
        }
        items.push({ cat, at: backgroundTime(fromAgo, toAgo), text: pick(TEMPLATES[cat]), address: addr ?? address(district) });
      }
    };

    for (const [cat, n] of Object.entries(COUNTS) as Array<[SeedCategory, number]>) {
      addBackground(cat, n, null, 7 * DAY, 20 * 60e3);
    }
    addBackground('heating', HEATING_BACKGROUND - HEATING_BACKGROUND_IN_X, null, 7 * DAY, 20 * 60e3);
    addBackground('heating', HEATING_BACKGROUND_IN_X, 'x', 7 * DAY, 3 * DAY);

    BURST_BY_HOUR.forEach((n, i) => {
      const bucketStart = now - (BURST_BY_HOUR.length - i) * HOUR;
      for (let j = 0; j < n; j++) {
        items.push({
          cat: 'heating',
          at: Math.min(now - 1000, bucketStart + 60e3 + rnd() * (HOUR - 120e3)),
          text: pick(TEMPLATES.heating),
          address: address('x'),
        });
      }
    });

    items.sort((a, b) => a.at - b.at);
    const result: SeedResult = { created: 0, byCategory: {}, mismatches: 0 };
    for (const it of items) {
      const r = this.complaints.ingest({ text: it.text, address: it.address }, Math.round(it.at));
      result.created++;
      result.byCategory[r.category] = (result.byCategory[r.category] ?? 0) + 1;
      if (r.category !== it.cat) result.mismatches++;
    }
    return result;
  }
}
