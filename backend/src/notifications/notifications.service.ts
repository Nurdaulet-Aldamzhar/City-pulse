import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from "@nestjs/common";
import { DatabaseService } from "../core/database.service";

export interface ResidentNotification {
  id: number;
  complaintId: number | null;
  message: string;
  isRead: boolean;
  createdAt: number;
}

interface NotificationRow {
  id: number;
  complaint_id: number | null;
  message: string;
  is_read: number;
  created_at: number;
}

@Injectable()
export class NotificationsService implements OnModuleInit {
  constructor(private readonly db: DatabaseService) {}

  onModuleInit(): void {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS notifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        complaint_id INTEGER REFERENCES complaints(id) ON DELETE CASCADE,
        message TEXT NOT NULL,
        is_read INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      )
    `);

    this.db.run(`
      CREATE INDEX IF NOT EXISTS idx_notifications_user
      ON notifications(user_id, created_at DESC, id DESC)
    `);

    // Уведомление создаётся только для владельца обращения.
    // Изменение статуса группы автоматически обновляет обращения через
    // существующий триггер, поэтому уведомления появляются и в этом случае.
    this.db.run(`
      CREATE TRIGGER IF NOT EXISTS trg_resident_status_notification
      AFTER UPDATE OF status ON complaints
      WHEN OLD.status IS NOT NEW.status AND NEW.user_id IS NOT NULL
      BEGIN
        INSERT INTO notifications
          (user_id, complaint_id, message, is_read, created_at)
        VALUES (
          NEW.user_id,
          NEW.id,
          'Статус обращения №' || NEW.id || ' изменён: ' ||
          CASE LOWER(COALESCE(NEW.status, 'submitted'))
            WHEN 'accepted' THEN 'принято администрацией'
            WHEN 'open' THEN 'принято администрацией'
            WHEN 'in_progress' THEN 'в работе'
            WHEN 'processing' THEN 'в работе'
            WHEN 'resolved' THEN 'решено'
            WHEN 'closed' THEN 'решено'
            WHEN 'rejected' THEN 'отклонено'
            ELSE 'обновлён'
          END || '.',
          0,
          CAST(strftime('%s', 'now') AS INTEGER) * 1000
        );
      END
    `);

    // Когда житель привязывает анонимное обращение к аккаунту,
    // сообщаем, что теперь оно доступно в личном кабинете.
    this.db.run(`
      CREATE TRIGGER IF NOT EXISTS trg_resident_claim_notification
      AFTER UPDATE OF user_id ON complaints
      WHEN OLD.user_id IS NULL AND NEW.user_id IS NOT NULL
      BEGIN
        INSERT INTO notifications
          (user_id, complaint_id, message, is_read, created_at)
        VALUES (
          NEW.user_id,
          NEW.id,
          'Обращение №' || NEW.id || ' добавлено в ваш личный кабинет.',
          0,
          CAST(strftime('%s', 'now') AS INTEGER) * 1000
        );
      END
    `);
  }

  listForUser(userId: number): ResidentNotification[] {
    const rows = this.db.all<NotificationRow>(
      `SELECT id, complaint_id, message, is_read, created_at
       FROM notifications
       WHERE user_id = ?
       ORDER BY created_at DESC, id DESC
       LIMIT 100`,
      userId,
    );

    return rows.map((row) => ({
      id: row.id,
      complaintId: row.complaint_id,
      message: row.message,
      isRead: row.is_read === 1,
      createdAt: row.created_at,
    }));
  }

  unreadCount(userId: number): number {
    const result = this.db.get<{ count: number }>(
      "SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0",
      userId,
    );

    return result?.count ?? 0;
  }

  markRead(userId: number, notificationId: number): { success: true } {
    const result = this.db.run(
      "UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?",
      notificationId,
      userId,
    );

    if (result.changes === 0) {
      const existing = this.db.get<{ id: number }>(
        "SELECT id FROM notifications WHERE id = ? AND user_id = ?",
        notificationId,
        userId,
      );

      if (!existing) {
        throw new NotFoundException("Уведомление не найдено.");
      }
    }

    return { success: true };
  }

  markAllRead(userId: number): { success: true; updated: number } {
    const result = this.db.run(
      "UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0",
      userId,
    );

    return { success: true, updated: result.changes };
  }

  /**
   * Отправляет жителю ответ администрации в личный кабинет.
   * Если обращение подано без аккаунта, отправить некому.
   */
  sendReplyToOwner(complaintId: number, message: string): { success: true } {
    const complaint = this.db.get<{ id: number; user_id: number | null }>(
      "SELECT id, user_id FROM complaints WHERE id = ?",
      complaintId,
    );

    if (!complaint) {
      throw new NotFoundException("Обращение не найдено.");
    }

    if (complaint.user_id === null) {
      throw new BadRequestException(
        "Обращение подано без аккаунта: отправить ответ некому.",
      );
    }

    this.db.run(
      `INSERT INTO notifications (user_id, complaint_id, message, is_read, created_at)
       VALUES (?, ?, ?, 0, ?)`,
      complaint.user_id,
      complaint.id,
      `Ответ администрации по обращению №${complaint.id}: ${message}`,
      Date.now(),
    );

    return { success: true };
  }
}