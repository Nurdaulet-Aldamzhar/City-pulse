import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../core/admin.guard';
import { StatsService } from './stats.service';

@Controller()
@UseGuards(AdminGuard)
export class StatsController {
  constructor(private readonly stats: StatsService) {}

  /** Счётчики по категориям и районам. ?hours=168 задаёт период. */
  @Get('stats')
  getStats(@Query() q: { hours?: string }) {
    return this.stats.stats(q);
  }

  /** Точки для карты. */
  @Get('map')
  getMap(@Query() q: { hours?: string }) {
    return this.stats.mapPoints(q);
  }
}
