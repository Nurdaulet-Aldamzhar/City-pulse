import { Module } from '@nestjs/common';
import { ClustersModule } from '../clusters/clusters.module';
import { HandoffController } from './handoff.controller';
import { HandoffService } from './handoff.service';

@Module({
  imports: [ClustersModule],
  controllers: [HandoffController],
  providers: [HandoffService],
})
export class HandoffModule {}