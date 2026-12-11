import { Body, Controller, Get, Param, ParseIntPipe, Patch, Query, Req, UseGuards } from '@nestjs/common';
import { IsIn } from 'class-validator';
import type { Request } from 'express';
import { AuditService } from '../audit/audit.service';
import { CLUSTER_STATUSES } from '../common/categories';
import { ClusterStatus } from '../common/types';
import { AdminGuard } from '../core/admin.guard';
import { EventsService } from '../core/events.service';
import { ClustersService, ListClustersQuery } from './clusters.service';

export class UpdateClusterStatusDto {
  @IsIn(CLUSTER_STATUSES, { message: 'Статус должен быть open, in_progress или resolved.' })
  status!: ClusterStatus;
}

@Controller('clusters')
@UseGuards(AdminGuard)
export class ClustersController {
  constructor(
    private readonly clusters: ClustersService,
    private readonly events: EventsService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  list(@Query() query: ListClustersQuery) {
    return this.clusters.list(query);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateClusterStatusDto, @Req() req: Request) {
    const from = this.clusters.setStatus(id, dto.status);
    if (from !== dto.status) {
      this.audit.log(req, 'cluster_status', 'cluster', id, { from, to: dto.status });
    }
    this.events.emit('cluster', { id, status: dto.status });
    return { ok: true };
  }
}