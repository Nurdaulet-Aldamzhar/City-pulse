import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  StreamableFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { FilesInterceptor } from "@nestjs/platform-express";
import { memoryStorage } from "multer";
import { ThrottlerGuard } from "@nestjs/throttler";

import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { AdminGuard } from "../core/admin.guard";
import { EventsService } from "../core/events.service";

import {
  ComplaintsService,
  CreateFeedbackInput,
  ListComplaintsQuery,
} from "./complaints.service";
import { CreateComplaintDto } from "./create-complaint.dto";
import { AnonymousComplaintClaimsService } from "./anonymous-complaint-claims.service";
import {
  ComplaintPhotosService,
  UploadedComplaintImage,
} from "./complaint-photos.service";

interface RequestWithAuthorization {
  headers: {
    authorization?: string;
  };
}

interface ResidentJwtPayload {
  sub?: number | string;
  email?: string;
}

interface ResidentRequest {
  user: {
    sub: number | string;
    email?: string;
  };
}

const MAX_PHOTOS = 5;
const MAX_PHOTO_SIZE = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

@Controller("complaints")
export class ComplaintsController {
  constructor(
    private readonly complaints: ComplaintsService,
    private readonly events: EventsService,
    private readonly jwt: JwtService,
    private readonly claims: AnonymousComplaintClaimsService,
    private readonly photos: ComplaintPhotosService,
  ) {}

  /**
   * Создание обращения.
   * Можно отправить без фотографий и без регистрации.
   */
  @Post()
  @UseGuards(ThrottlerGuard)
  @UseInterceptors(
    FilesInterceptor("photos", MAX_PHOTOS, {
      storage: memoryStorage(),
      limits: {
        files: MAX_PHOTOS,
        fileSize: MAX_PHOTO_SIZE,
      },
      fileFilter: (_request, file, callback) => {
        if (!ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
          callback(
            new BadRequestException(
              "Разрешены только фотографии JPG, PNG и WebP.",
            ),
            false,
          );
          return;
        }

        callback(null, true);
      },
    }),
  )
  @HttpCode(201)
  async create(
    @Body() dto: CreateComplaintDto,
    @Req() req: RequestWithAuthorization,
    @UploadedFiles() files: UploadedComplaintImage[] = [],
  ) {
    const userId = await this.getOptionalResidentId(req.headers.authorization);

    const result = this.complaints.ingest({
      text: dto.text,
      address: dto.address,
      userId,
    });

    const savedPhotos = await this.photos.saveFiles(result.id, files ?? []);

    const payload = {
      id: result.id,
      category: result.category,
      district: result.district?.id ?? null,
      clusterId: result.clusterId,
    };

    this.events.emit("complaint", payload);

    // Gemini, оценка опасности по фото и поиск координат идут в фоне:
    // ответ жителю их не ждёт.
    void this.complaints
      .enrichAfterCreate(result.id, dto.text, dto.address, files ?? [])
      .then((changed) => {
        if (changed) {
          this.events.emit("complaint", payload);
        }
      });

    if (userId) {
      return {
        ...result,
        photos: savedPhotos,
      };
    }

    const claimToken = this.claims.createTokenForComplaint(result.id);

    return {
      ...result,
      photos: savedPhotos,
      claimToken,
    };
  }

  /** История обращений текущего жителя вместе с фотографиями. */
  @Get("my")
  @UseGuards(JwtAuthGuard)
  myComplaints(@Req() req: ResidentRequest) {
    const userId = Number(req.user.sub);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new BadRequestException("Некорректный ID пользователя.");
    }

    const complaints = this.complaints.listForResident(userId);

    return complaints.map((complaint) => ({
      ...complaint,
      photos: this.photos.listForComplaint(complaint.id),
    }));
  }

  /** Привязка анонимного обращения к аккаунту. */
  @Post(":id/claim")
  @UseGuards(JwtAuthGuard)
  @HttpCode(200)
  claimAnonymousComplaint(
    @Param("id") id: string,
    @Body() body: { claimToken?: string },
    @Req() req: ResidentRequest,
  ) {
    const userId = Number(req.user.sub);
    const complaintId = Number(id);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new BadRequestException("Некорректный ID пользователя.");
    }

    if (!Number.isSafeInteger(complaintId) || complaintId <= 0) {
      throw new BadRequestException("Некорректный номер обращения.");
    }

    if (typeof body?.claimToken !== "string") {
      throw new BadRequestException("Не передан секрет обращения.");
    }

    return this.claims.claimComplaint(userId, complaintId, body.claimToken);
  }

  /** Отзыв владельца по завершённому обращению. */
  @Post(":id/feedback")
  @UseGuards(JwtAuthGuard)
  @HttpCode(201)
  createFeedback(
    @Param("id") id: string,
    @Body() body: CreateFeedbackInput,
    @Req() req: ResidentRequest,
  ) {
    const userId = Number(req.user.sub);
    const complaintId = Number(id);

    if (
      !Number.isSafeInteger(userId) ||
      userId <= 0 ||
      !Number.isSafeInteger(complaintId) ||
      complaintId <= 0
    ) {
      throw new BadRequestException("Некорректные данные обращения.");
    }

    return this.complaints.createFeedback(userId, complaintId, body);
  }

  /** Просмотр загруженной фотографии. */
  @Get("photos/:filename")
  @Header("Cache-Control", "public, max-age=3600")
  async getPhoto(@Param("filename") filename: string): Promise<StreamableFile> {
    const photo = await this.photos.readPhoto(filename);

    return new StreamableFile(photo.buffer, {
      type: photo.mimeType,
      disposition: "inline",
    });
  }

  /** Административный список обращений вместе с фотографиями. */
  @Get()
  @UseGuards(AdminGuard)
  list(@Query() query: ListComplaintsQuery) {
    const complaints = this.complaints.list(query);

    return complaints.map((complaint) => ({
      ...complaint,
      photos: this.photos.listForComplaint(complaint.id),
    }));
  }

  /** Необязательная проверка токена для анонимной формы. */
  private async getOptionalResidentId(
    authorization?: string,
  ): Promise<number | null> {
    if (!authorization?.startsWith("Bearer ")) {
      return null;
    }

    const token = authorization.slice("Bearer ".length).trim();

    if (!token) {
      return null;
    }

    try {
      const payload = await this.jwt.verifyAsync<ResidentJwtPayload>(token);

      const userId = Number(payload.sub);

      if (!Number.isSafeInteger(userId) || userId <= 0) {
        return null;
      }

      return userId;
    } catch {
      return null;
    }
  }
}