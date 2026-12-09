import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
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

@Controller("complaints")
export class ComplaintsController {
  constructor(
    private readonly complaints: ComplaintsService,
    private readonly events: EventsService,
    private readonly jwt: JwtService,
  ) {}

  /** Создание обращения. Анонимная отправка разрешена. */
  @Post()
  @UseGuards(ThrottlerGuard)
  @HttpCode(201)
  async create(
    @Body() dto: CreateComplaintDto,
    @Req() req: RequestWithAuthorization,
  ) {
    const userId = await this.getOptionalResidentId(req.headers.authorization);

    const result = this.complaints.ingest({
      text: dto.text,
      address: dto.address,
      userId,
    });

    const payload = {
      id: result.id,
      category: result.category,
      district: result.district?.id ?? null,
      clusterId: result.clusterId,
    };

    this.events.emit("complaint", payload);

    void this.complaints.locate(result.id, dto.address).then((found) => {
      if (found) {
        this.events.emit("complaint", payload);
      }
    });

    return result;
  }

  /** История обращений текущего жителя. */
  @Get("my")
  @UseGuards(JwtAuthGuard)
  myComplaints(@Req() req: ResidentRequest) {
    const userId = Number(req.user.sub);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return [];
    }

    return this.complaints.listForResident(userId);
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
      return null;
    }

    return this.complaints.createFeedback(userId, complaintId, body);
  }

  /** Административный список всех обращений. */
  @Get()
  @UseGuards(AdminGuard)
  list(@Query() query: ListComplaintsQuery) {
    return this.complaints.list(query);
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
