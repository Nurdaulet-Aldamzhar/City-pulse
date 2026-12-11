import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { CATEGORIES, URGENCY_LABELS } from '../common/categories';
import { ClusterRow } from '../common/types';
import { AppConfigService } from '../core/app-config.service';
import { DatabaseService } from '../core/database.service';

export interface ServiceConfig {
  id: string;
  name: string;
  email?: string;
  webhookUrl?: string;
  categories?: string[];
}

export interface ChannelResult {
  channel: 'webhook' | 'email';
  ok: boolean;
  error?: string;
}

export interface HandoffResult {
  id: number;
  serviceId: string;
  serviceName: string;
  /** Хотя бы один настоящий канал (webhook или письмо) доставил сообщение. */
  delivered: boolean;
  /** Каналы не настроены: передача только записана в журнал. */
  recordedOnly: boolean;
  results: ChannelResult[];
}

interface HandoffRow {
  id: number;
  service_id: string;
  service_name: string;
  delivered: number;
  mode: string;
  results: string;
  note: string | null;
  actor: string;
  created_at: number;
}

const TZ = 'Asia/Almaty';

const fmtDate = (ts: number) =>
  new Date(ts).toLocaleString('ru-RU', { timeZone: TZ, dateStyle: 'short', timeStyle: 'short' });

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

@Injectable()
export class HandoffService implements OnModuleInit {
  private readonly log = new Logger(HandoffService.name);
  private readonly services: ServiceConfig[];

  constructor(
    private readonly db: DatabaseService,
    private readonly appConfig: AppConfigService,
    private readonly env: ConfigService,
  ) {
    const file = env.get<string>('SERVICES_PATH') || path.join(process.cwd(), 'config', 'services.json');
    this.services = this.loadServices(file);
  }

  onModuleInit(): void {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS service_handoffs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        cluster_id INTEGER NOT NULL REFERENCES clusters(id) ON DELETE CASCADE,
        service_id TEXT NOT NULL,
        service_name TEXT NOT NULL,
        delivered INTEGER NOT NULL DEFAULT 0,
        mode TEXT NOT NULL,
        results TEXT NOT NULL DEFAULT '[]',
        subject TEXT NOT NULL,
        body TEXT NOT NULL,
        note TEXT,
        actor TEXT NOT NULL,
        created_at INTEGER NOT NULL
      )
    `);
    this.db.run('CREATE INDEX IF NOT EXISTS idx_handoffs_cluster ON service_handoffs(cluster_id, created_at DESC)');
  }

  private loadServices(file: string): ServiceConfig[] {
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as { services?: ServiceConfig[] };
      return (raw.services ?? []).filter((s) => s && s.id && s.name);
    } catch (e) {
      this.log.warn(`Не удалось прочитать ${file}: ${(e as Error).message}. Список служб пуст.`);
      return [];
    }
  }

  private smtpReady(): boolean {
    return Boolean(this.env.get<string>('SMTP_HOST'));
  }

  /** Список служб для интерфейса. Адреса webhook наружу не отдаём: в них бывают секреты. */
  listServices() {
    return this.services.map((s) => ({
      id: s.id,
      name: s.name,
      categories: s.categories ?? [],
      channels: {
        webhook: Boolean(s.webhookUrl),
        email: Boolean(s.email) && this.smtpReady(),
      },
    }));
  }

  suggestedFor(category: string): string | null {
    return this.services.find((s) => s.categories?.includes(category))?.id ?? null;
  }

  private cluster(id: number): ClusterRow {
    const c = this.db.get<ClusterRow>('SELECT * FROM clusters WHERE id = ?', id);
    if (!c) throw new NotFoundException('Инцидент не найден');
    return c;
  }

  /** Письмо для службы: факты об инциденте и последние обращения жителей. */
  buildLetter(clusterId: number, note?: string): { subject: string; body: string } {
    const c = this.cluster(clusterId);
    const category = (CATEGORIES[c.category] ?? CATEGORIES.other).ru;
    const district = this.appConfig.districtRef(c.district_id)?.name ?? 'район не определён';

    const complaints = this.db.all<{ text: string; address: string | null; created_at: number }>(
      `SELECT text, address, created_at FROM complaints
        WHERE cluster_id = ? ORDER BY created_at DESC LIMIT 10`,
      clusterId,
    );
    const addresses = [...new Set(complaints.map((x) => x.address).filter((a): a is string => Boolean(a)))];

    const lines = [
      `Инцидент №${c.id} (CityPulse AI)`,
      `Категория: ${category}`,
      `Район: ${district}`,
      `Срочность: ${URGENCY_LABELS[c.urgency] ?? c.urgency}`,
      `Обращений жителей: ${c.count}`,
      `Первое обращение: ${fmtDate(c.first_at)}`,
      `Последнее обращение: ${fmtDate(c.last_at)}`,
      `Адреса: ${addresses.length ? addresses.join('; ') : 'не указаны'}`,
    ];
    if (note?.trim()) lines.push('', `Комментарий администрации: ${note.trim()}`);
    lines.push('', 'Последние обращения:');
    complaints.forEach((x, i) => {
      lines.push(`${i + 1}. ${cut(x.text.replace(/\s+/g, ' '), 300)}${x.address ? ` (${x.address})` : ''}`);
    });
    lines.push('', 'Просим принять меры и сообщить о результате.');

    return { subject: `CityPulse: инцидент №${c.id}, ${category}, ${district}`, body: lines.join('\n') };
  }

  /** Всё, что нужно панели: службы, подсказка, черновик письма, история передач. */
  overview(clusterId: number) {
    const c = this.cluster(clusterId);
    return {
      services: this.listServices(),
      suggestedServiceId: this.suggestedFor(c.category),
      preview: this.buildLetter(clusterId),
      history: this.history(clusterId),
    };
  }

  history(clusterId: number) {
    return this.db
      .all<HandoffRow>('SELECT * FROM service_handoffs WHERE cluster_id = ? ORDER BY created_at DESC, id DESC LIMIT 20', clusterId)
      .map((r) => ({
        id: r.id,
        serviceId: r.service_id,
        serviceName: r.service_name,
        delivered: r.delivered === 1,
        mode: r.mode,
        results: JSON.parse(r.results) as ChannelResult[],
        note: r.note,
        actor: r.actor,
        createdAt: r.created_at,
      }));
  }

  async send(clusterId: number, serviceId: string, note: string | undefined, actor: string): Promise<HandoffResult> {
    const service = this.services.find((s) => s.id === serviceId);
    if (!service) throw new BadRequestException('Такой службы нет в config/services.json');

    const { subject, body } = this.buildLetter(clusterId, note);
    const c = this.cluster(clusterId);
    const results: ChannelResult[] = [];

    if (service.webhookUrl) {
      results.push(await this.viaWebhook(service, c, subject, body, note, actor));
    }
    if (service.email && this.smtpReady()) {
      results.push(await this.viaEmail(service.email, subject, body));
    }

    const delivered = results.some((r) => r.ok);
    const recordedOnly = results.length === 0;
    const mode = recordedOnly ? 'recorded' : delivered ? 'sent' : 'failed';

    const { lastInsertRowid } = this.db.run(
      `INSERT INTO service_handoffs
         (cluster_id, service_id, service_name, delivered, mode, results, subject, body, note, actor, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      clusterId, service.id, service.name, delivered ? 1 : 0, mode,
      JSON.stringify(results), subject, body, note?.trim() || null, actor, Date.now(),
    );

    return { id: lastInsertRowid, serviceId: service.id, serviceName: service.name, delivered, recordedOnly, results };
  }

  private async viaWebhook(
    service: ServiceConfig,
    c: ClusterRow,
    subject: string,
    text: string,
    note: string | undefined,
    actor: string,
  ): Promise<ChannelResult> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const res = await fetch(service.webhookUrl as string, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          type: 'citypulse.handoff',
          service: { id: service.id, name: service.name },
          incident: {
            id: c.id,
            title: c.title,
            category: c.category,
            district: c.district_id,
            urgency: c.urgency,
            count: c.count,
            firstAt: c.first_at,
            lastAt: c.last_at,
          },
          subject,
          text,
          note: note?.trim() || null,
          sentBy: actor,
          sentAt: Date.now(),
        }),
        signal: controller.signal,
      });
      if (!res.ok) return { channel: 'webhook', ok: false, error: `Ответ ${res.status}` };
      return { channel: 'webhook', ok: true };
    } catch (e) {
      return { channel: 'webhook', ok: false, error: (e as Error).name === 'AbortError' ? 'Таймаут 10 с' : (e as Error).message };
    } finally {
      clearTimeout(timer);
    }
  }

  private async viaEmail(to: string, subject: string, text: string): Promise<ChannelResult> {
    try {
      // Пакет nodemailer нужен только для писем: npm i nodemailer в папке backend.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const nodemailer = require('nodemailer');
      const port = Number(this.env.get<string>('SMTP_PORT')) || 587;
      const user = this.env.get<string>('SMTP_USER');
      const transport = nodemailer.createTransport({
        host: this.env.get<string>('SMTP_HOST'),
        port,
        secure: this.env.get<string>('SMTP_SECURE') === '1' || port === 465,
        auth: user ? { user, pass: this.env.get<string>('SMTP_PASS') } : undefined,
      });
      await transport.sendMail({
        from: this.env.get<string>('SMTP_FROM') || user,
        to,
        subject,
        text,
      });
      return { channel: 'email', ok: true };
    } catch (e) {
      return { channel: 'email', ok: false, error: (e as Error).message };
    }
  }
}