import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from './app-config.service';
import { DatabaseService } from './database.service';

export interface GeoPoint {
  lat: number;
  lng: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Определяет координаты по адресу через Nominatim (OpenStreetMap).
 * Правила сервиса: не чаще 1 запроса в секунду и с понятным User-Agent.
 */
@Injectable()
export class GeocoderService {
  private readonly log = new Logger(GeocoderService.name);
  private queue: Promise<unknown> = Promise.resolve();
  private readonly enabled = process.env.GEOCODE !== 'off' && process.env.NODE_ENV !== 'test';
  private readonly city = process.env.GEOCODE_CITY || 'Петропавловск';

  constructor(
    private readonly db: DatabaseService,
    private readonly config: AppConfigService,
  ) {
    this.db.run('CREATE TABLE IF NOT EXISTS geocode_cache (query TEXT PRIMARY KEY, lat REAL, lng REAL)');
  }

  async find(address: string): Promise<GeoPoint | null> {
    const key = address.toLowerCase().replace(/\s+/g, ' ').trim();
    if (!this.enabled || key.length < 3) return null;

    const cached = this.db.get<{ lat: number | null; lng: number | null }>(
      'SELECT lat, lng FROM geocode_cache WHERE query = ?', key,
    );
    if (cached) {
      if (cached.lat === null || cached.lng === null) {
        this.log.warn(`Адрес «${key}» ранее не нашёлся (результат сохранён в кэше)`);
        return null;
      }
      return { lat: cached.lat, lng: cached.lng };
    }

    // Очередь: запросы идут по одному, с паузой больше секунды.
    const run = this.queue.then(() => this.fetchPoint(key));
    this.queue = run.then(() => sleep(1100));
    return run;
  }

  private async fetchPoint(key: string): Promise<GeoPoint | null> {
    const [[south, west], [north, east]] = this.config.mapBounds;
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('limit', '1');
    url.searchParams.set('q', `${key}, ${this.city}`);
    url.searchParams.set('viewbox', `${west},${north},${east},${south}`);
    url.searchParams.set('bounded', '1'); // искать только внутри рамки города

    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'CityPulseAI-student-project/1.0', 'Accept-Language': 'ru' },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        this.log.warn(`Nominatim ответил кодом ${res.status} для «${key}»`);
        return null; // не запоминаем: возможно, временная ошибка
      }

      const found = (await res.json()) as Array<{ lat: string; lon: string }>;
      if (found.length === 0) {
        this.log.warn(`Адрес не найден: «${key}»`);
        this.db.run('INSERT OR REPLACE INTO geocode_cache (query, lat, lng) VALUES (?, NULL, NULL)', key);
        return null;
      }
      const point = { lat: Number(found[0].lat), lng: Number(found[0].lon) };
      this.db.run('INSERT OR REPLACE INTO geocode_cache (query, lat, lng) VALUES (?, ?, ?)', key, point.lat, point.lng);
      this.log.log(`Адрес «${key}» → ${point.lat}, ${point.lng}`);
      return point;
    } catch (err) {
      this.log.warn(`Геокодирование не удалось: ${(err as Error).message}`);
      return null;
    }
  }
}