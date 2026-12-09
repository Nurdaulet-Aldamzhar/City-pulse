import { Injectable, Logger } from "@nestjs/common";
import { AppConfigService } from "./app-config.service";
import { DatabaseService } from "./database.service";

export interface GeoPoint {
  lat: number;
  lng: number;
}

interface NominatimResult {
  lat: string;
  lon: string;
  address?: {
    house_number?: string;
    road?: string;
  };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function normalizeHouseNumber(value: string): string {
  return value.toLowerCase().replace(/[\s.]/g, "");
}

/** Извлекает номер дома из адреса: "ул. Абая, дом 25" или "ул. Абая 25". */
function getRequestedHouseNumber(address: string): string | null {
  const match =
    address.match(
      /(?:дом|д\.?|№)\s*(\d+[а-яa-z]?)(?:\s*[/\-]\s*(\d+[а-яa-z]?))?/i,
    ) ??
    address.match(
      /(?:^|[,\s])(\d+[а-яa-z]?)(?:\s*[/\-]\s*(\d+[а-яa-z]?))?\s*$/i,
    );

  if (!match) return null;

  return normalizeHouseNumber(match[2] ? `${match[1]}/${match[2]}` : match[1]);
}

/**
 * Определяет координаты адреса через Nominatim.
 * Для адресов с номером дома принимает только результат с совпадающим домом.
 */
@Injectable()
export class GeocoderService {
  private readonly log = new Logger(GeocoderService.name);
  private queue: Promise<unknown> = Promise.resolve();

  private readonly enabled =
    process.env.GEOCODE !== "off" && process.env.NODE_ENV !== "test";

  private readonly city = process.env.GEOCODE_CITY || "Петропавловск";

  constructor(
    private readonly db: DatabaseService,
    private readonly config: AppConfigService,
  ) {
    this.db.run(
      "CREATE TABLE IF NOT EXISTS geocode_cache (query TEXT PRIMARY KEY, lat REAL, lng REAL)",
    );
  }

  async find(address: string): Promise<GeoPoint | null> {
    const key = address.toLowerCase().replace(/\s+/g, " ").trim();

    if (!this.enabled || key.length < 3) return null;

    const cached = this.db.get<{ lat: number | null; lng: number | null }>(
      "SELECT lat, lng FROM geocode_cache WHERE query = ?",
      key,
    );

    if (
      cached?.lat !== null &&
      cached?.lat !== undefined &&
      cached?.lng !== null &&
      cached?.lng !== undefined
    ) {
      return { lat: cached.lat, lng: cached.lng };
    }

    const run = this.queue.then(() => this.fetchPoint(key));
    this.queue = run.then(() => sleep(1100));

    return run;
  }

  private async fetchPoint(key: string): Promise<GeoPoint | null> {
    const [[south, west], [north, east]] = this.config.mapBounds;

    const url = new URL("https://nominatim.openstreetmap.org/search");

    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("limit", "5");
    url.searchParams.set("q", `${key}, ${this.city}, Kazakhstan`);
    url.searchParams.set("viewbox", `${west},${north},${east},${south}`);
    url.searchParams.set("bounded", "1");
    url.searchParams.set("countrycodes", "kz");

    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": "CityPulseAI-student-project/1.0",
          "Accept-Language": "ru",
        },
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) {
        this.log.warn(
          `Nominatim ответил кодом ${response.status} для «${key}»`,
        );
        return null;
      }

      const results = (await response.json()) as NominatimResult[];

      if (!results.length) {
        this.log.warn(`Адрес не найден: «${key}»`);
        return null;
      }

      const requestedHouse = getRequestedHouseNumber(key);

      let selected: NominatimResult | undefined;

      if (requestedHouse) {
        selected = results.find((item) => {
          const foundHouse = item.address?.house_number;
          return (
            foundHouse && normalizeHouseNumber(foundHouse) === requestedHouse
          );
        });

        if (!selected) {
          this.log.warn(
            `Не найдено точное совпадение номера дома для адреса «${key}»`,
          );
          return null;
        }
      } else {
        selected = results[0];
      }

      const lat = Number(selected.lat);
      const lng = Number(selected.lon);

      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        this.log.warn(`Некорректные координаты для адреса «${key}»`);
        return null;
      }

      const point = { lat, lng };

      this.db.run(
        "INSERT OR REPLACE INTO geocode_cache (query, lat, lng) VALUES (?, ?, ?)",
        key,
        point.lat,
        point.lng,
      );

      this.log.log(`Адрес «${key}» → ${point.lat}, ${point.lng}`);

      return point;
    } catch (error) {
      this.log.warn(`Геокодирование не удалось: ${(error as Error).message}`);
      return null;
    }
  }
}
