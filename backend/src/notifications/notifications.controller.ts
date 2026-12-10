import {
  BadRequestException,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Req,
  UseGuards,
} from "@nestjs/common";
import { JwtAuthGuard, AuthenticatedRequest } from "../auth/jwt-auth.guard";
import { NotificationsService } from "./notifications.service";

@Controller("notifications")
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@Req() request: AuthenticatedRequest) {
    const userId = Number(request.user.sub);
    this.validateUserId(userId);

    return {
      items: this.notifications.listForUser(userId),
      unreadCount: this.notifications.unreadCount(userId),
    };
  }

  @Patch("read-all")
  markAllRead(@Req() request: AuthenticatedRequest) {
    const userId = Number(request.user.sub);
    this.validateUserId(userId);

    return this.notifications.markAllRead(userId);
  }

  @Patch(":id/read")
  markRead(
    @Param("id", ParseIntPipe) notificationId: number,
    @Req() request: AuthenticatedRequest,
  ) {
    const userId = Number(request.user.sub);
    this.validateUserId(userId);

    return this.notifications.markRead(userId, notificationId);
  }

  private validateUserId(userId: number): void {
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      throw new BadRequestException("Некорректный ID пользователя.");
    }
  }
}
