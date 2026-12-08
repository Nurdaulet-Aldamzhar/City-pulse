import type { CategoryId, ClusterStatus } from './types';

export const CAT_ORDER: CategoryId[] = ['roads', 'lighting', 'waste', 'heating'];
export const CAT_RU: Record<CategoryId, string> = {
  roads: 'Дороги',
  lighting: 'Освещение',
  waste: 'Мусор',
  heating: 'Отопление',
  other: 'Прочее',
};
export const STATUS_RU: Record<ClusterStatus, string> = {
  open: 'Новый',
  in_progress: 'В работе',
  resolved: 'Решён',
};
export const PERIODS = [
  { hours: 24, label: 'За 24 часа', short: 'за 24 часа' },
  { hours: 168, label: 'За 7 дней', short: 'за 7 дней' },
  { hours: 720, label: 'За 30 дней', short: 'за 30 дней' },
];

export const fmt = (n: number) => n.toLocaleString('ru-RU');

export function ago(ts: number): string {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 60) return 'только что';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} мин назад`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} ч назад`;
  return `${Math.round(h / 24)} дн назад`;
}

/** «1 из 1 000» вместо 0,001: так проще понять, насколько это необычно. */
export function oneIn(p: number): string {
  if (p < 1e-6) return 'меньше 1 из миллиона';
  return `1 из ${fmt(Math.round(1 / p))}`;
}
