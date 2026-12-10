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

const HOUSE_WITH_WORD =
  /(?:дом|д\.?|№)\s*(\d+[а-яa-z]?)(?:\s*[/\-]\s*(\d+[а-яa-z]?))?/i;
const HOUSE_AT_END =
  /(?:^|[,\s])(\d+[а-яa-z]?)(?:\s*[/\-]\s*(\d+[а-яa-z]?))?\s*$/i;

/** Извлекает номер дома из адреса: "ул. Абая, дом 25" или "ул. Абая 25". */
function getRequestedHouseNumber(address: string): string | null {
  const match = address.match(HOUSE_WITH_WORD) ?? address.match(HOUSE_AT_END);

  if (!match) return null;

  return normalizeHouseNumber(match[2] ? `${match[1]}/${match[2]}` : match[1]);
}

/** Название улицы без номера дома и слов «ул.», «улица», «проспект». */
function getStreetName(address: string): string {
  return address
    .replace(HOUSE_WITH_WORD, " ")
    .replace(HOUSE_AT_END, " ")
    .replace(/(^|[\s,])(ул|улица|пр|пр-т|проспект|переулок|пер)\.?(?=[\s,]|$)/gi, " ")
    .replace(/[,\s]+/g, " ")
    .trim();
}

/**
 * Определяет координаты адреса через Nominatim.
 * Сначала ищет точный дом, если дома нет в OpenStreetMap, ставит точку на улицу.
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

  private async search(
    params: Record<string, string>,
  ): Promise<NominatimResult[]> {
    const [[south, west], [north, east]] = this.config.mapBounds;

    const url = new URL("https://nominatim.openstreetmap.org/search");

    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("limit", "10");
    url.searchParams.set("viewbox", `${west},${north},${east},${south}`);
    url.searchParams.set("bounded", "1");
    url.searchParams.set("countrycodes", "kz");

    for (const [name, value] of Object.entries(params)) {
      url.searchParams.set(name, value);
    }

    const response = await fetch(url, {
      headers: {
        "User-Agent": "CityPulseAI-student-project/1.0",
        "Accept-Language": "ru",
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      this.log.warn(`Nominatim ответил кодом ${response.status}`);
      return [];
    }

    return (await response.json()) as NominatimResult[];
  }

  private async fetchPoint(key: string): Promise<GeoPoint | null> {
    try {
      const house = getRequestedHouseNumber(key);
      const street = getStreetName(key);

      const findHouse = (items: NominatimResult[]) =>
        items.find((item) => {
          const found = item.address?.house_number;
          return found && normalizeHouseNumber(found) === house;
        });

      // 1. Обычный запрос.
      let results = await this.search({
        q: `${key}, ${this.city}, Kazakhstan`,
      });

      let selected: NominatimResult | undefined = house
        ? findHouse(results)
        : results[0];

      // 2. Структурный запрос: «87 Пушкина» + город.
      if (!selected && house && street) {
        await sleep(1100);

        const structured = await this.search({
          street: `${house} ${street}`,
          city: this.city,
          country: "Kazakhstan",
        });

        selected = findHouse(structured);

        if (!results.length) results = structured;
      }

      // 3. Дома нет в OpenStreetMap: ставим точку на нужную улицу.
      if (!selected && house && street) {
        const stem = street.toLowerCase().slice(0, Math.max(4, street.length - 2));

        selected = results.find((item) =>
          item.address?.road?.toLowerCase().includes(stem),
        );

        if (selected) {
          this.log.warn(
            `Дом ${house} не найден в OSM, точка поставлена на улицу «${street}»`,
          );
        }
      }

      if (!selected) {
        this.log.warn(`Адрес не найден: «${key}»`);
        return null;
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