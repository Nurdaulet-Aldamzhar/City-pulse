import {
  Injectable,
  NotFoundException,
  OnModuleInit,
  BadRequestException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseService } from "../core/database.service";

export interface UploadedComplaintImage {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}

export interface ComplaintPhoto {
  id: number;
  url: string;
  originalName: string;
  mimeType: string;
  size: number;
  createdAt: number;
}

export interface PhotoFile {
  buffer: Buffer;
  mimeType: string;
}

const MAX_FILES = 5;
const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

@Injectable()
export class ComplaintPhotosService implements OnModuleInit {
  private readonly uploadDirectory = join(
    process.cwd(),
    "uploads",
    "complaints",
  );

  /** В старых базах есть колонка file_name NOT NULL: её тоже нужно заполнять. */
  private hasLegacyFileName = false;

  constructor(private readonly db: DatabaseService) {}

  async onModuleInit(): Promise<void> {
    await mkdir(this.uploadDirectory, { recursive: true });

    this.db.run(`
      CREATE TABLE IF NOT EXISTS complaint_photos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        complaint_id INTEGER NOT NULL,
        filename TEXT UNIQUE,
        original_name TEXT NOT NULL DEFAULT 'photo',
        mime_type TEXT NOT NULL DEFAULT 'image/jpeg',
        file_size INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (complaint_id)
          REFERENCES complaints(id)
          ON DELETE CASCADE
      )
    `);

    await this.migratePhotoTable();

    this.db.run(`
      CREATE INDEX IF NOT EXISTS idx_complaint_photos_complaint
      ON complaint_photos(complaint_id)
    `);
  }

  /**
   * Проверяет существующую таблицу и добавляет отсутствующие колонки.
   * Старые записи и обращения не удаляются.
   */
  private async migratePhotoTable(): Promise<void> {
    const columns = this.db.all<{ name: string }>(
      "PRAGMA table_info(complaint_photos)",
    );

    const existing = new Set(columns.map((column) => column.name));
    this.hasLegacyFileName = existing.has("file_name");

    const migrations: Array<{
      name: string;
      sql: string;
    }> = [
      {
        name: "filename",
        sql: "ALTER TABLE complaint_photos ADD COLUMN filename TEXT",
      },
      {
        name: "original_name",
        sql: "ALTER TABLE complaint_photos ADD COLUMN original_name TEXT NOT NULL DEFAULT 'photo'",
      },
      {
        name: "mime_type",
        sql: "ALTER TABLE complaint_photos ADD COLUMN mime_type TEXT NOT NULL DEFAULT 'image/jpeg'",
      },
      {
        name: "file_size",
        sql: "ALTER TABLE complaint_photos ADD COLUMN file_size INTEGER NOT NULL DEFAULT 0",
      },
      {
        name: "created_at",
        sql: "ALTER TABLE complaint_photos ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0",
      },
    ];

    for (const migration of migrations) {
      if (!existing.has(migration.name)) {
        this.db.run(migration.sql);
      }
    }

    // Заполняем отсутствующие имена файлов для старых записей.
    const rows = this.db.all<{ id: number }>(
      `SELECT id
       FROM complaint_photos
       WHERE filename IS NULL OR filename = ''`,
    );

    for (const row of rows) {
      const filename = `${randomUUID()}.jpg`;

      this.db.run(
        `UPDATE complaint_photos
         SET filename = ?
         WHERE id = ?`,
        filename,
        row.id,
      );
    }

    // Заполняем старые записи временем миграции.
    this.db.run(
      `UPDATE complaint_photos
       SET created_at = ?
       WHERE created_at IS NULL OR created_at = 0`,
      Date.now(),
    );

    // Исправляем пустые значения метаданных.
    this.db.run(`
      UPDATE complaint_photos
      SET original_name = 'photo'
      WHERE original_name IS NULL OR original_name = ''
    `);

    this.db.run(`
      UPDATE complaint_photos
      SET mime_type = 'image/jpeg'
      WHERE mime_type IS NULL OR mime_type = ''
    `);

    this.db.run(`
      UPDATE complaint_photos
      SET file_size = 0
      WHERE file_size IS NULL
    `);
  }

  async saveFiles(
    complaintId: number,
    files: UploadedComplaintImage[] = [],
  ): Promise<ComplaintPhoto[]> {
    if (!files.length) {
      return [];
    }

    if (files.length > MAX_FILES) {
      throw new BadRequestException(
        `Можно загрузить не более ${MAX_FILES} фотографий.`,
      );
    }

    const savedFiles: Array<{
      filename: string;
      id: number;
    }> = [];

    try {
      for (const file of files) {
        const extension = ALLOWED_TYPES[file.mimetype];

        if (!extension) {
          throw new BadRequestException("Разрешены только JPG, PNG и WebP.");
        }

        if (!file.buffer || file.buffer.length === 0) {
          throw new BadRequestException("Получен пустой файл.");
        }

        if (file.buffer.length > MAX_FILE_SIZE) {
          throw new BadRequestException(
            "Размер одной фотографии не должен превышать 5 МБ.",
          );
        }

        if (!this.hasValidImageSignature(file.buffer, file.mimetype)) {
          throw new BadRequestException(
            "Содержимое файла не соответствует формату изображения.",
          );
        }

        const filename = `${randomUUID()}${extension}`;
        const filepath = join(this.uploadDirectory, filename);
        const originalName = this.sanitizeOriginalName(file.originalname);

        await writeFile(filepath, file.buffer, { flag: "wx" });

        const result = this.hasLegacyFileName
          ? this.db.run(
              `INSERT INTO complaint_photos
                (complaint_id, file_name, filename, original_name,
                 mime_type, file_size, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)`,
              complaintId,
              filename,
              filename,
              originalName,
              file.mimetype,
              file.buffer.length,
              Date.now(),
            )
          : this.db.run(
              `INSERT INTO complaint_photos
                (complaint_id, filename, original_name,
                 mime_type, file_size, created_at)
               VALUES (?, ?, ?, ?, ?, ?)`,
              complaintId,
              filename,
              originalName,
              file.mimetype,
              file.buffer.length,
              Date.now(),
            );

        savedFiles.push({
          filename,
          id: result.lastInsertRowid,
        });
      }

      return this.listForComplaint(complaintId);
    } catch (error) {
      for (const saved of savedFiles) {
        this.db.run("DELETE FROM complaint_photos WHERE id = ?", saved.id);

        await unlink(join(this.uploadDirectory, saved.filename)).catch(
          () => undefined,
        );
      }

      throw error;
    }
  }

  listForComplaint(complaintId: number): ComplaintPhoto[] {
    const rows = this.db.all<{
      id: number;
      filename: string;
      original_name: string;
      mime_type: string;
      file_size: number;
      created_at: number;
    }>(
      `SELECT
          id,
          filename,
          original_name,
          mime_type,
          file_size,
          created_at
       FROM complaint_photos
       WHERE complaint_id = ?
       ORDER BY id ASC`,
      complaintId,
    );

    return rows.map((row) => ({
      id: row.id,
      url: this.photoUrl(row.filename),
      originalName: row.original_name,
      mimeType: row.mime_type,
      size: row.file_size,
      createdAt: row.created_at,
    }));
  }

  async readPhoto(filename: string): Promise<PhotoFile> {
    if (!/^[a-f0-9-]{36}\.(jpg|png|webp)$/i.test(filename)) {
      throw new NotFoundException("Фотография не найдена.");
    }

    const row = this.db.get<{ mime_type: string }>(
      `SELECT mime_type
       FROM complaint_photos
       WHERE filename = ?`,
      filename,
    );

    if (!row || !ALLOWED_TYPES[row.mime_type]) {
      throw new NotFoundException("Фотография не найдена.");
    }

    try {
      const buffer = await readFile(join(this.uploadDirectory, filename));

      return {
        buffer,
        mimeType: row.mime_type,
      };
    } catch {
      throw new NotFoundException("Файл фотографии не найден.");
    }
  }

  private photoUrl(filename: string): string {
    return `/api/complaints/photos/${encodeURIComponent(filename)}`;
  }

  private sanitizeOriginalName(name: string): string {
    const basename = name.replace(/\\/g, "/").split("/").pop() ?? "photo";

    return (
      basename.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 120) || "photo"
    );
  }

  private hasValidImageSignature(buffer: Buffer, mimeType: string): boolean {
    if (mimeType === "image/jpeg") {
      return (
        buffer.length >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
      );
    }

    if (mimeType === "image/png") {
      return (
        buffer.length >= 8 &&
        buffer
          .subarray(0, 8)
          .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      );
    }

    if (mimeType === "image/webp") {
      return (
        buffer.length >= 12 &&
        buffer.toString("ascii", 0, 4) === "RIFF" &&
        buffer.toString("ascii", 8, 12) === "WEBP"
      );
    }

    return false;
  }
}
