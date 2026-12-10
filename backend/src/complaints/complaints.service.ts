import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from "@nestjs/common";

import {
  AREA_WIDE,
  CATEGORIES,
  URGENCY_LABELS,
  isCategory,
} from "../common/categories";
import {
  AiInsight,
  Analysis,
  ComplaintDto,
  ComplaintRow,
  IngestResult,
} from "../common/types";
import { HOUR, clampHours, clampInt, placeInPolygon } from "../common/util";
import { AppConfigService } from "../core/app-config.service";
import { DatabaseService } from "../core/database.service";
import { GeoPoint, GeocoderService } from "../core/geocoder.service";
import { similarity } from "../nlp/analyzer";
import { GeminiImage, GeminiService } from "../nlp/gemini.service";
import { NlpService } from "../nlp/nlp.service";

const MATCH_WINDOW_MS = 72 * HOUR;
const AREA_WINDOW_MS = 24 * HOUR;

export interface ListComplaintsQuery {
  hours?: string;
  category?: string;
  district?: string;
  cluster?: string;
  limit?: string;
  offset?: string;
}

export interface ComplaintStatusHistory {
  id: number;
  status: string;
  comment: string | null;
  createdAt: number;
}

export interface ComplaintFeedback {
  id: number;
  resolutionRating: number;
  speedRating: number;
  platformRating: number;
  comment: string | null;
  createdAt: number;
}

export interface CreateFeedbackInput {
  resolutionRating: number;
  speedRating: number;
  platformRating: number;
  comment?: string;
}

@Injectable()
export class ComplaintsService implements OnModuleInit {
  constructor(
    private readonly db: DatabaseService,
    private readonly config: AppConfigService,
    private readonly nlp: NlpService,
    private readonly geocoder: GeocoderService,
    private readonly gemini: GeminiService,
  ) {}

  onModuleInit(): void {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS complaint_status_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        complaint_id INTEGER NOT NULL,
        status TEXT NOT NULL,
        comment TEXT,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (complaint_id)
          REFERENCES complaints(id)
          ON DELETE CASCADE
      )
    `);

    this.db.run(`
      CREATE INDEX IF NOT EXISTS idx_complaint_history_complaint
      ON complaint_status_history(complaint_id, created_at)
    `);

    this.db.run(`
      INSERT INTO complaint_status_history
        (complaint_id, status, comment, created_at)
      SELECT
        c.id,
        COALESCE(NULLIF(c.status, ''), 'submitted'),
        'Обращение зарегистрировано',
        c.created_at
      FROM complaints c
      WHERE NOT EXISTS (
        SELECT 1
        FROM complaint_status_history h
        WHERE h.complaint_id = c.id
      )
    `);

    this.db.run(`
      CREATE TRIGGER IF NOT EXISTS trg_complaint_history_insert
      AFTER INSERT ON complaints
      BEGIN
        INSERT INTO complaint_status_history
          (complaint_id, status, comment, created_at)
        VALUES (
          NEW.id,
          COALESCE(NULLIF(NEW.status, ''), 'submitted'),
          'Обращение отправлено',
          NEW.created_at
        );
      END
    `);

    this.db.run(`
      CREATE TRIGGER IF NOT EXISTS trg_complaint_history_update
      AFTER UPDATE OF status ON complaints
      WHEN OLD.status IS NOT NEW.status
      BEGIN
        INSERT INTO complaint_status_history
          (complaint_id, status, comment, created_at)
        VALUES (
          NEW.id,
          COALESCE(NULLIF(NEW.status, ''), 'submitted'),
          'Статус обращения обновлён администрацией',
          CAST(strftime('%s', 'now') AS INTEGER) * 1000
        );
      END
    `);

    this.db.run(`
      CREATE TRIGGER IF NOT EXISTS trg_cluster_status_to_complaints
      AFTER UPDATE OF status ON clusters
      WHEN OLD.status IS NOT NEW.status
      BEGIN
        UPDATE complaints
        SET status = CASE LOWER(NEW.status)
          WHEN 'resolved' THEN 'resolved'
          WHEN 'closed' THEN 'resolved'
          WHEN 'in_progress' THEN 'in_progress'
          WHEN 'processing' THEN 'in_progress'
          WHEN 'accepted' THEN 'accepted'
          WHEN 'open' THEN 'accepted'
          ELSE 'submitted'
        END
        WHERE cluster_id = NEW.id
          AND status IS NOT CASE LOWER(NEW.status)
            WHEN 'resolved' THEN 'resolved'
            WHEN 'closed' THEN 'resolved'
            WHEN 'in_progress' THEN 'in_progress'
            WHEN 'processing' THEN 'in_progress'
            WHEN 'accepted' THEN 'accepted'
            WHEN 'open' THEN 'accepted'
            ELSE 'submitted'
          END;
      END
    `);

    // Отдельные отзывы жителей о результате решения проблемы.
    this.db.run(`
      CREATE TABLE IF NOT EXISTS complaint_feedback (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        complaint_id INTEGER NOT NULL UNIQUE,
        user_id INTEGER NOT NULL,
        resolution_rating INTEGER NOT NULL
          CHECK (resolution_rating BETWEEN 1 AND 5),
        speed_rating INTEGER NOT NULL
          CHECK (speed_rating BETWEEN 1 AND 5),
        platform_rating INTEGER NOT NULL
          CHECK (platform_rating BETWEEN 1 AND 5),
        comment TEXT,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (complaint_id)
          REFERENCES complaints(id)
          ON DELETE CASCADE,
        FOREIGN KEY (user_id)
          REFERENCES users(id)
          ON DELETE CASCADE
      )
    `);

    this.db.run(`
      CREATE INDEX IF NOT EXISTS idx_complaint_feedback_user
      ON complaint_feedback(user_id, created_at)
    `);
  }

  /**
   * Анализирует обращение, находит или создаёт инцидент
   * и сохраняет жалобу. userId необязателен.
   */
  ingest(
    input: {
      text: string;
      address?: string;
      userId?: number | null;
    },
    now = Date.now(),
  ): IngestResult {
    const text = input.text.trim();
    const address = (input.address ?? "").trim();
    const a = this.nlp.analyze(text, address);

    return this.db.transaction(() => {
      let clusterId = this.findCluster(a, now);
      const merged = clusterId !== null;

      if (clusterId === null) {
        clusterId = this.db.run(
          `INSERT INTO clusters
            (category, district_id, title, urgency, status, first_at, last_at, count)
           VALUES (?, ?, ?, ?, 'open', ?, ?, 0)`,
          a.category,
          a.district,
          text.slice(0, 140),
          a.urgency,
          now,
          now,
        ).lastInsertRowid;
      }

      const id = this.db.run(
        `INSERT INTO complaints
          (text, address, addr_key, category, confidence, district_id,
           urgency, urgency_reasons, cluster_id, sig, x, y, created_at, user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)`,
        text,
        address || null,
        a.addrKey,
        a.category,
        a.confidence,
        a.district,
        a.urgency,
        JSON.stringify(a.urgencyReasons),
        clusterId,
        JSON.stringify(a.sig),
        now,
        input.userId ?? null,
      ).lastInsertRowid;

      if (a.district) {
        const district = this.config.byId.get(a.district);

        if (district) {
          const [x, y] = placeInPolygon(id, district.polygon);

          this.db.run(
            "UPDATE complaints SET x = ?, y = ? WHERE id = ?",
            x,
            y,
            id,
          );
        }
      }

      const cluster = this.db.get<{
        count: number;
        urgency: number;
        last_at: number;
      }>(
        "SELECT count, urgency, last_at FROM clusters WHERE id = ?",
        clusterId,
      );

      if (!cluster) {
        throw new Error(`Не удалось найти инцидент ${clusterId}`);
      }

      const count = cluster.count + 1;
      let urgency = Math.max(cluster.urgency, a.urgency);

      if (count >= 5) {
        urgency = 3;
      } else if (count >= 2) {
        urgency = Math.max(urgency, 2);
      }

      this.db.run(
        `UPDATE clusters
         SET count = ?, urgency = ?, last_at = ?,
             district_id = COALESCE(district_id, ?)
         WHERE id = ?`,
        count,
        urgency,
        Math.max(cluster.last_at, now),
        a.district,
        clusterId,
      );

      return {
        id,
        address: address || null,
        category: a.category,
        categoryLabel: CATEGORIES[a.category].ru,
        confidence: a.confidence,
        district: this.config.districtRef(a.district),
        urgency: a.urgency,
        urgencyLabel: URGENCY_LABELS[a.urgency],
        urgencyReasons: a.urgencyReasons,
        clusterId,
        clusterCount: count,
        clusterUrgency: urgency,
        merged,
        createdAt: now,
      };
    });
  }

  /**
   * Всё, что делается с обращением после сохранения:
   * разбор Gemini (текст и фото), оценка опасности и определение координат.
   * Не бросает ошибок. Возвращает true, если что-то изменилось.
   */
  async enrichAfterCreate(
    id: number,
    text: string,
    address: string | undefined,
    images: GeminiImage[],
  ): Promise<boolean> {
    const userAddress = (address ?? "").trim();
    const city = process.env.GEOCODE_CITY || "Петропавловск";

    // Gemini и поиск по адресу жителя идут одновременно.
    const [insight, userPoint] = await Promise.all([
      this.gemini
        .analyze(text, userAddress, images, {
          city,
          bounds: this.config.mapBounds,
        })
        .catch(() => null),
      userAddress
        ? this.geocoder.find(userAddress).catch(() => null)
        : Promise.resolve<GeoPoint | null>(null),
    ]);

    let changed = false;

    if (insight) {
      this.db.run(
        "UPDATE complaints SET ai_insight = ? WHERE id = ?",
        JSON.stringify(insight),
        id,
      );
      this.applyAiSeverity(id, insight, images.length > 0);
      changed = true;
    }

    const aiAddress = insight?.address.trim() ?? "";
    let point: GeoPoint | null = userPoint;
    let source = "osm";

    // 1. Адрес не нашёлся: пробуем адрес, который исправил или нашёл Gemini.
    if (
      !point &&
      aiAddress &&
      aiAddress.toLowerCase() !== userAddress.toLowerCase()
    ) {
      point = await this.geocoder.find(aiAddress).catch(() => null);
    }

    // 2. Совсем не нашли: берём координаты от Gemini как приблизительные.
    if (!point && insight && insight.lat !== null && insight.lng !== null) {
      point = { lat: insight.lat, lng: insight.lng };
      source = "ai";
    }

    if (point) {
      this.db.run(
        "UPDATE complaints SET lat = ?, lng = ?, geo_source = ? WHERE id = ?",
        point.lat,
        point.lng,
        source,
        id,
      );
      changed = true;
    }

    // Адрес из текста сохраняем, только если житель оставил поле пустым.
    if (!userAddress && aiAddress) {
      this.db.run(
        "UPDATE complaints SET address = ? WHERE id = ? AND (address IS NULL OR address = '')",
        aiAddress,
        id,
      );
      changed = true;
    }

    return changed;
  }

  /**
   * Повышает срочность по оценке Gemini. Только вверх, только когда есть фото
   * и оно подтверждает текст, и причина записывается в urgencyReasons.
   */
  private applyAiSeverity(
    id: number,
    insight: AiInsight,
    hasPhotos: boolean,
  ): void {
    if (!hasPhotos || insight.photoMatchesText === false) {
      return;
    }

    const row = this.db.get<{
      urgency: number;
      cluster_id: number;
      urgency_reasons: string;
    }>(
      "SELECT urgency, cluster_id, urgency_reasons FROM complaints WHERE id = ?",
      id,
    );

    if (!row || insight.severity <= row.urgency) {
      return;
    }

    let reasons: string[] = [];

    try {
      reasons = JSON.parse(row.urgency_reasons || "[]") as string[];
    } catch {
      reasons = [];
    }

    reasons.push(
      `ИИ по фото: ${insight.severityReason || "повышенная опасность"}`,
    );

    this.db.run(
      "UPDATE complaints SET urgency = ?, urgency_reasons = ? WHERE id = ?",
      insight.severity,
      JSON.stringify(reasons),
      id,
    );

    this.db.run(
      "UPDATE clusters SET urgency = MAX(urgency, ?) WHERE id = ?",
      insight.severity,
      row.cluster_id,
    );
  }

  private parseInsight(raw: string | null | undefined): AiInsight | null {
    if (!raw) {
      return null;
    }

    try {
      return JSON.parse(raw) as AiInsight;
    } catch {
      return null;
    }
  }

  async locate(id: number, address?: string): Promise<boolean> {
    if (!address?.trim()) {
      return false;
    }

    const point = await this.geocoder.find(address);

    if (!point) {
      return false;
    }

    this.db.run(
      "UPDATE complaints SET lat = ?, lng = ? WHERE id = ?",
      point.lat,
      point.lng,
      id,
    );

    return true;
  }

  private findCluster(a: Analysis, now: number): number | null {
    const rows = this.db.all<{
      cluster_id: number;
      sig: string;
      district_id: string | null;
      addr_key: string;
    }>(
      `SELECT c.cluster_id, c.sig, c.district_id, c.addr_key
       FROM complaints c
       JOIN clusters k ON k.id = c.cluster_id
       WHERE c.category = ?
         AND c.created_at >= ?
         AND c.created_at <= ?
         AND k.status != 'resolved'
       ORDER BY c.created_at DESC
       LIMIT 400`,
      a.category,
      now - MATCH_WINDOW_MS,
      now,
    );

    const [newStreet, newHouse] = a.addrKey.split("|");
    let best: { id: number; sim: number } | null = null;

    for (const row of rows) {
      if (a.district && row.district_id && a.district !== row.district_id) {
        continue;
      }

      const [rowStreet, rowHouse] = (row.addr_key || "|").split("|");
      let requiredSimilarity = 0.6;

      if (newStreet && rowStreet) {
        if (newStreet !== rowStreet) {
          continue;
        }

        if (newHouse && rowHouse && newHouse !== rowHouse) {
          continue;
        }

        requiredSimilarity = 0.34;
      } else if (!a.district && !row.district_id) {
        requiredSimilarity = 0.7;
      }

      const { sim, shared } = similarity(
        a.sig,
        JSON.parse(row.sig) as string[],
      );

      if (
        shared >= 2 &&
        sim >= requiredSimilarity &&
        (!best || sim > best.sim)
      ) {
        best = { id: row.cluster_id, sim };
      }
    }

    if (best) {
      return best.id;
    }

    if (AREA_WIDE.has(a.category) && a.district) {
      const cluster = this.db.get<{ id: number }>(
        `SELECT id
         FROM clusters
         WHERE category = ?
           AND district_id = ?
           AND status != 'resolved'
           AND last_at >= ?
           AND last_at <= ?
         ORDER BY last_at DESC
         LIMIT 1`,
        a.category,
        a.district,
        now - AREA_WINDOW_MS,
        now,
      );

      if (cluster) {
        return cluster.id;
      }
    }

    return null;
  }

  /** Общий список обращений для административной панели. */
  list(q: ListComplaintsQuery, now = Date.now()): ComplaintDto[] {
    const where = ["created_at <= ?"];
    const args: Array<string | number> = [now];

    if (q.hours) {
      where.push("created_at >= ?");
      args.push(now - clampHours(q.hours) * HOUR);
    }

    if (isCategory(q.category)) {
      where.push("category = ?");
      args.push(q.category);
    }

    if (q.district) {
      where.push("district_id = ?");
      args.push(q.district);
    }

    if (q.cluster) {
      where.push("cluster_id = ?");
      args.push(clampInt(q.cluster, 0, 0, 1e9));
    }

    const limit = clampInt(q.limit, 50, 1, 200);
    const offset = clampInt(q.offset, 0, 0, 1e9);

    const rows = this.db.all<ComplaintRow>(
      `SELECT *
       FROM complaints
       WHERE ${where.join(" AND ")}
       ORDER BY created_at DESC, id DESC
       LIMIT ? OFFSET ?`,
      ...args,
      limit,
      offset,
    );

    return rows.map((row) => ({
      ...this.toDto(row),
      ai: this.parseInsight(row.ai_insight),
    }));
  }

  /** История обращений конкретного жителя. */
  listForResident(userId: number): Array<
    ComplaintDto & {
      status: string;
      statusHistory: ComplaintStatusHistory[];
      feedback: ComplaintFeedback | null;
    }
  > {
    const rows = this.db.all<
      ComplaintRow & {
        status: string;
        feedback_id: number | null;
        feedback_resolution_rating: number | null;
        feedback_speed_rating: number | null;
        feedback_platform_rating: number | null;
        feedback_comment: string | null;
        feedback_created_at: number | null;
      }
    >(
      `SELECT
         c.*,
         f.id AS feedback_id,
         f.resolution_rating AS feedback_resolution_rating,
         f.speed_rating AS feedback_speed_rating,
         f.platform_rating AS feedback_platform_rating,
         f.comment AS feedback_comment,
         f.created_at AS feedback_created_at
       FROM complaints c
       LEFT JOIN complaint_feedback f
         ON f.complaint_id = c.id AND f.user_id = ?
       WHERE c.user_id = ?
       ORDER BY c.created_at DESC, c.id DESC
       LIMIT 200`,
      userId,
      userId,
    );

    return rows.map((row) => {
      const history = this.db.all<{
        id: number;
        status: string;
        comment: string | null;
        created_at: number;
      }>(
        `SELECT h.id, h.status, h.comment, h.created_at
         FROM complaint_status_history h
         INNER JOIN complaints c ON c.id = h.complaint_id
         WHERE h.complaint_id = ?
           AND c.user_id = ?
         ORDER BY h.created_at ASC, h.id ASC`,
        row.id,
        userId,
      );

      const feedback: ComplaintFeedback | null = row.feedback_id
        ? {
            id: row.feedback_id,
            resolutionRating: row.feedback_resolution_rating ?? 0,
            speedRating: row.feedback_speed_rating ?? 0,
            platformRating: row.feedback_platform_rating ?? 0,
            comment: row.feedback_comment,
            createdAt: row.feedback_created_at ?? 0,
          }
        : null;

      return {
        ...this.toDto(row),
        status: row.status || "submitted",
        statusHistory: history.map((item) => ({
          id: item.id,
          status: item.status,
          comment: item.comment,
          createdAt: item.created_at,
        })),
        feedback,
      };
    });
  }

  /** Создаёт один отзыв владельца по завершённому обращению. */
  createFeedback(
    userId: number,
    complaintId: number,
    input: CreateFeedbackInput,
  ): ComplaintFeedback {
    const ratings = [
      input.resolutionRating,
      input.speedRating,
      input.platformRating,
    ];

    if (
      ratings.some(
        (rating) => !Number.isInteger(rating) || rating < 1 || rating > 5,
      )
    ) {
      throw new BadRequestException("Каждую оценку нужно выбрать от 1 до 5.");
    }

    const comment = (input.comment ?? "").trim();

    if (comment.length > 1000) {
      throw new BadRequestException(
        "Комментарий не должен превышать 1000 символов.",
      );
    }

    return this.db.transaction(() => {
      const complaint = this.db.get<{ id: number; status: string }>(
        `SELECT id, status
         FROM complaints
         WHERE id = ? AND user_id = ?`,
        complaintId,
        userId,
      );

      if (!complaint) {
        throw new NotFoundException("Обращение не найдено в вашем аккаунте.");
      }

      const status = (complaint.status || "").toLowerCase();

      if (status !== "resolved" && status !== "closed") {
        throw new BadRequestException(
          "Оставить отзыв можно после решения обращения.",
        );
      }

      const existing = this.db.get<{ id: number }>(
        `SELECT id
         FROM complaint_feedback
         WHERE complaint_id = ?`,
        complaintId,
      );

      if (existing) {
        throw new ConflictException(
          "Вы уже оставили отзыв по этому обращению.",
        );
      }

      const createdAt = Date.now();

      const result = this.db.run(
        `INSERT INTO complaint_feedback
          (complaint_id, user_id, resolution_rating,
           speed_rating, platform_rating, comment, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        complaintId,
        userId,
        input.resolutionRating,
        input.speedRating,
        input.platformRating,
        comment || null,
        createdAt,
      );

      return {
        id: result.lastInsertRowid,
        resolutionRating: input.resolutionRating,
        speedRating: input.speedRating,
        platformRating: input.platformRating,
        comment: comment || null,
        createdAt,
      };
    });
  }

  isEmpty(): boolean {
    return (
      this.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM complaints")!.n ===
      0
    );
  }

  private toDto(row: ComplaintRow): ComplaintDto {
    return {
      id: row.id,
      text: row.text,
      address: row.address,
      category: row.category,
      categoryLabel: (CATEGORIES[row.category] ?? CATEGORIES.other).ru,
      confidence: row.confidence,
      district: this.config.districtRef(row.district_id),
      urgency: row.urgency,
      urgencyLabel: URGENCY_LABELS[row.urgency],
      urgencyReasons: JSON.parse(row.urgency_reasons || "[]") as string[],
      clusterId: row.cluster_id,
      createdAt: row.created_at,
    };
  }
}