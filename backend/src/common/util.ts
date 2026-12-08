/** Детерминированный генератор псевдослучайных чисел (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Point = [number, number];

export function pointInPolygon(p: Point, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Точка внутри полигона, стабильная для данного seed.
 * Это приблизительное размещение на схеме района, а не геокодирование адреса.
 */
export function placeInPolygon(seed: number, poly: Point[]): Point {
  const rnd = mulberry32(seed * 7919 + 13);
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  for (let i = 0; i < 300; i++) {
    const p: Point = [x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0)];
    if (pointInPolygon(p, poly)) return [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10];
  }
  return [(x0 + x1) / 2, (y0 + y1) / 2];
}

export function clampInt(v: unknown, def: number, min: number, max: number): number {
  const n = Number.parseInt(String(v), 10);
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, n));
}

export function clampHours(v: unknown, fallback = 168): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(24 * 30, Math.max(1, Math.round(n)));
}

export const HOUR = 3600e3;
