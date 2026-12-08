import { Body, Controller, Get, HttpCode, Post, Query, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AdminGuard } from '../core/admin.guard';
import { EventsService } from '../core/events.service';
import { ComplaintsService, ListComplaintsQuery } from './complaints.service';
import { CreateComplaintDto } from './create-complaint.dto';

@Controller('complaints')
export class ComplaintsController {
  constructor(
    private readonly complaints: ComplaintsService,
    private readonly events: EventsService,
  ) {}

  /** Открытый метод: сюда пишут жители. Ограничен по частоте (RATE_LIMIT_PER_MIN). */
  @Post()
  @UseGuards(ThrottlerGuard)
  @HttpCode(201)
  create(@Body() dto: CreateComplaintDto) {
    const result = this.complaints.ingest({ text: dto.text, address: dto.address });
    const payload = {
      id: result.id,
      category: result.category,
      district: result.district?.id ?? null,
      clusterId: result.clusterId,
    };
    this.events.emit('complaint', payload);

    // Координаты ищем в фоне, житель не ждёт. Нашлись, и карта у админа обновится ещё раз.
    void this.complaints.locate(result.id, dto.address).then((found) => {
      if (found) this.events.emit('complaint', payload);
    });
    return result;
  }

  /** Только для администрации: тексты обращений могут содержать персональные данные. */
  @Get()
  @UseGuards(AdminGuard)
  list(@Query() query: ListComplaintsQuery) {
    return this.complaints.list(query);
  }
}