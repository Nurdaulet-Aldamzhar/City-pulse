export type CategoryId = 'roads' | 'lighting' | 'waste' | 'heating' | 'other';
export type ClusterStatus = 'open' | 'in_progress' | 'resolved';
export type UrgencyLevel = 1 | 2 | 3;

export interface CategoryInfo {
  id: CategoryId;
  ru: string;
  en: string;
  /** Для фраз вида «обращений об отоплении». */
  about: string;
}

export interface District {
  id: string;
  name: string;
  /** «в районе X», используется в тексте сигнала. */
  where?: string;
  streets: string[];
  /** Основы слов для поиска района в тексте. Значение с «=» в начале ищется как целое слово. */
  aliases: string[];
  /** Координаты на схеме 600x420. */
  center: [number, number];
  polygon: [number, number][];
}

export interface DistrictRef {
  id: string;
  name: string;
}

/** Результат разбора текста обращения. */
export interface Analysis {
  category: CategoryId;
  confidence: number;
  district: string | null;
  urgency: UrgencyLevel;
  urgencyReasons: string[];
  /** Основы слов для поиска похожих обращений. */
  sig: string[];
  /** «улица|дом» в нормализованном виде. */
  addrKey: string;
}

export interface IngestResult {
  id: number;
  address: string | null;
  category: CategoryId;
  categoryLabel: string;
  confidence: number;
  district: DistrictRef | null;
  urgency: UrgencyLevel;
  urgencyLabel: string;
  urgencyReasons: string[];
  clusterId: number;
  clusterCount: number;
  clusterUrgency: number;
  merged: boolean;
  createdAt: number;
}

/** Разбор обращения моделью Gemini. Может отсутствовать. */
export interface AiInsight {
  summary: string;
  photoDescription: string;
  photoMatchesText: boolean | null;
  severity: number;
  severityReason: string;
  advice: string;
  address: string;
  lat: number | null;
  lng: number | null;
}

export interface ComplaintDto {
  id: number;
  text: string;
  address: string | null;
  category: CategoryId;
  categoryLabel: string;
  confidence: number;
  district: DistrictRef | null;
  urgency: number;
  urgencyLabel: string;
  urgencyReasons: string[];
  clusterId: number;
  createdAt: number;
  /** Заполняется только в админском списке. */
  ai?: AiInsight | null;
}

export interface ClusterDto {
  id: number;
  title: string;
  category: CategoryId;
  categoryLabel: string;
  district: DistrictRef | null;
  urgency: number;
  urgencyLabel: string;
  status: ClusterStatus;
  count: number;
  firstAt: number;
  lastAt: number;
}

export interface AlertDto {
  category: CategoryId;
  categoryLabel: string;
  district: DistrictRef;
  count: number;
  expected: number;
  probability: number;
  severity: 'high' | 'medium';
  windowHours: number;
  since: number;
  series: number[];
  clusterId: number | null;
  messageEn: string;
  messageRu: string;
}

// ---------- строки таблиц SQLite ----------

export interface ComplaintRow {
  id: number;
  text: string;
  address: string | null;
  addr_key: string;
  category: CategoryId;
  confidence: number;
  district_id: string | null;
  urgency: number;
  urgency_reasons: string;
  cluster_id: number;
  sig: string;
  x: number | null;
  y: number | null;
  created_at: number;
  ai_insight?: string | null;
}

export interface ClusterRow {
  id: number;
  category: CategoryId;
  district_id: string | null;
  title: string;
  urgency: number;
  status: ClusterStatus;
  first_at: number;
  last_at: number;
  count: number;
}