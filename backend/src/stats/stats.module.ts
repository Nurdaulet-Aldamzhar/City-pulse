import { Module } from '@nestjs/common';
import { PublicMapController } from './public-map.controller';
import { StatsController } from './stats.controller';
import { StatsService } from './stats.service';

@Module({
  controllers: [StatsController, PublicMapController],
  providers: [StatsService],
})
export class StatsModule {}
