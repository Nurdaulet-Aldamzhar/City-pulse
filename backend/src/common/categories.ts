import { CategoryId, CategoryInfo } from './types';

export const CATEGORIES: Record<CategoryId, CategoryInfo> = {
  roads: { id: 'roads', ru: 'Дороги', en: 'Roads', about: 'о дорогах' },
  lighting: { id: 'lighting', ru: 'Освещение', en: 'Lighting', about: 'об освещении' },
  waste: { id: 'waste', ru: 'Мусор', en: 'Waste', about: 'о мусоре' },
  heating: { id: 'heating', ru: 'Отопление', en: 'Heating', about: 'об отоплении' },
  other: { id: 'other', ru: 'Прочее', en: 'Other', about: 'о прочих проблемах' },
};

export const CATEGORY_IDS = Object.keys(CATEGORIES) as CategoryId[];

export function isCategory(v: unknown): v is CategoryId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(CATEGORIES, v);
}

/** Категории, где проблема затрагивает весь район: обращения объединяются по району и времени. */
export const AREA_WIDE = new Set<CategoryId>(['heating']);

export const URGENCY_LABELS: Record<number, string> = { 1: 'низкая', 2: 'средняя', 3: 'высокая' };

export const CLUSTER_STATUSES = ['open', 'in_progress', 'resolved'] as const;
