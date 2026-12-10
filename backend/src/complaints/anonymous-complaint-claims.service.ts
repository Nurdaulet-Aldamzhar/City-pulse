import { Injectable, NotFoundException, OnModuleInit } from "@nestjs/common";
import { createHash, randomBytes } from "node:crypto";
import { DatabaseService } from "../core/database.service";

@Injectable()
export class AnonymousComplaintClaimsService implements OnModuleInit {
  constructor(private readonly db: DatabaseService) {}

  /**
   * Добавляет поле для хеша одноразового секрета,
   * если его ещё нет в таблице complaints.
   */
  onModuleInit(): void {
    const columns = this.db.all<{ name: string }>(
      "PRAGMA table_info(complaints)",
    );

    const hasClaimToken = columns.some(
      (column) => column.name === "claim_token_hash",
    );

    if (!hasClaimToken) {
      this.db.run("ALTER TABLE complaints ADD COLUMN claim_token_hash TEXT");
    }
  }

  /**
   * Создаёт одноразовый секрет для анонимного обращения.
   * В базе сохраняется только SHA-256 хеш секрета.
   */
  createTokenForComplaint(complaintId: number): string {
    return this.db.transaction(() => {
      const complaint = this.db.get<{
        id: number;
        user_id: number | null;
      }>(
        `SELECT id, user_id
         FROM complaints
         WHERE id = ?`,
        complaintId,
      );

      if (!complaint || complaint.user_id !== null) {
        throw new NotFoundException("Анонимное обращение не найдено.");
      }

      const token = randomBytes(32).toString("hex");
      const tokenHash = this.hashToken(token);

      this.db.run(
        `UPDATE complaints
         SET claim_token_hash = ?
         WHERE id = ? AND user_id IS NULL`,
        tokenHash,
        complaintId,
      );

      return token;
    });
  }

  /**
   * Привязывает анонимное обращение к аккаунту.
   * Секрет действует только один раз.
   */
  claimComplaint(
    userId: number,
    complaintId: number,
    token: string,
  ): { id: number; claimed: true } {
    if (!/^[a-f0-9]{64}$/i.test(token)) {
      throw new NotFoundException(
        "Не удалось подтвердить право на это обращение.",
      );
    }

    return this.db.transaction(() => {
      const tokenHash = this.hashToken(token);

      const complaint = this.db.get<{ id: number }>(
        `SELECT id
         FROM complaints
         WHERE id = ?
           AND user_id IS NULL
           AND claim_token_hash = ?`,
        complaintId,
        tokenHash,
      );

      if (!complaint) {
        throw new NotFoundException(
          "Обращение не найдено или уже привязано к аккаунту.",
        );
      }

      this.db.run(
        `UPDATE complaints
         SET user_id = ?, claim_token_hash = NULL
         WHERE id = ?
           AND user_id IS NULL
           AND claim_token_hash = ?`,
        userId,
        complaintId,
        tokenHash,
      );

      return {
        id: complaintId,
        claimed: true,
      };
    });
  }

  private hashToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }
}
