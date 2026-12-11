// Типы для журнала действий, сроков и передачи в службы.
// Форма данных совпадает с ответами backend/src/audit, stats/sla.service и handoff.

import type { CategoryId, DistrictRef } from './types';

export interface AuditEntry {
  id: number;
  at: number;
  actor: string;
  action: string;
  entityType: string;
  entityId: number | null;
  details: Record<string, unknown>;
}

export interface AuditResponse {
  total: number;
  items: AuditEntry[];
}

export interface SlaGroup {
  id: string;
  name: string;
  resolved: number;
  avgHours: number | null;
  active: number;
  overdue: number;
}

export interface OverdueIncident {
  id: number;
  title: string;
  category: CategoryId;
  categoryLabel: string;
  district: DistrictRef | null;
  urgency: number;
  status: string;
  count: number;
  ageHours: number;
  slaHours: number;
  overdueHours: number;
}

export interface SlaReport {
  hours: number;
  sla: { high: number; medium: number; low: number };
  summary: {
    resolved: number;
    avgResolveHours: number | null;
    medianResolveHours: number | null;
    withinSlaPercent: number | null;
    active: number;
    overdue: number;
  };
  byDistrict: SlaGroup[];
  byCategory: SlaGroup[];
  overdue: OverdueIncident[];
}

export interface ServiceInfo {
  id: string;
  name: string;
  categories: string[];
  channels: { webhook: boolean; email: boolean };
}

export interface ChannelResult {
  channel: 'webhook' | 'email';
  ok: boolean;
  error?: string;
}

export interface HandoffHistoryItem {
  id: number;
  serviceId: string;
  serviceName: string;
  delivered: boolean;
  mode: 'sent' | 'failed' | 'recorded' | string;
  results: ChannelResult[];
  note: string | null;
  actor: string;
  createdAt: number;
}

export interface HandoffOverview {
  services: ServiceInfo[];
  suggestedServiceId: string | null;
  preview: { subject: string; body: string };
  history: HandoffHistoryItem[];
}

export interface HandoffSendResult {
  id: number;
  serviceId: string;
  serviceName: string;
  delivered: boolean;
  recordedOnly: boolean;
  results: ChannelResult[];
  movedToInProgress: boolean;
  history: HandoffHistoryItem[];
}