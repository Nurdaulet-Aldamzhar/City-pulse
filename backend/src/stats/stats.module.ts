import { Module } from '@nestjs/common';
import { PublicMapController } from './public-map.controller';
import { SlaController } from './sla.controller';
import { SlaService } from './sla.service';
import { StatsController } from './stats.controller';
import { StatsService } from './stats.service';

@Module({
  controllers: [StatsController, PublicMapController, SlaController],
  providers: [StatsService, SlaService],
})
export class StatsModule {}