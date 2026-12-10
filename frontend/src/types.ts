// Форма данных, которую отдаёт бэкенд (см. backend/src/common/types.ts).

export type CategoryId = 'roads' | 'lighting' | 'waste' | 'heating' | 'other';
export type ClusterStatus = 'open' | 'in_progress' | 'resolved';

export interface DistrictRef {
  id: string;
  name: string;
}

export interface District extends DistrictRef {
  where?: string;
  streets: string[];
  center: [number, number];
  polygon: [number, number][];
}

export interface AppConfig {
  city: string;
  map: { bounds: [[number, number], [number, number]] };
  adminProtected: boolean;
  districts: District[];
}

export interface IngestResult {
  id: number;
  address: string | null;
  category: CategoryId;
  categoryLabel: string;
  confidence: number;
  district: DistrictRef | null;
  urgency: number;
  urgencyLabel: string;
  urgencyReasons: string[];
  clusterId: number;
  clusterCount: number;
  clusterUrgency: number;
  merged: boolean;
  createdAt: number;
}

export type ByCategory = Record<CategoryId, number>;

export interface Stats {
  hours: number;
  total: number;
  byCategory: ByCategory;
  noDistrict: number;
  clusters: Record<ClusterStatus, number> & { distinct: number };
  mergedDuplicates: number;
  last24h: number;
}

export interface Alert {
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

export interface Cluster {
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

export interface Complaint {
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
  approx?: boolean;
}

export interface MapData {
  hours: number;
  unlocated: number;
  points: MapPoint[];
}

export interface AdminData {
  stats: Stats;
  alerts: Alert[];
  clusters: Cluster[];
  map: MapData;
  feed: Complaint[];
}