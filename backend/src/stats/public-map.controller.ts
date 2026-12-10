import { Controller, Get, Query } from '@nestjs/common';
import { StatsService } from './stats.service';

/** Публичная карта для жителей. Административная статистика остаётся защищённой. */
@Controller('public')
export class PublicMapController {
  constructor(private readonly stats: StatsService) {}

  @Get('map')
  getPublicMap(@Query() query: { hours?: string }) {
    return this.stats.mapPoints(query);
  }
}
