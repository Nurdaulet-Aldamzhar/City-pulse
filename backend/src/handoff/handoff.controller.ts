import { Body, Controller, Get, Param, ParseIntPipe, Post, Req, UseGuards } from '@nestjs/common';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import type { Request } from 'express';
import { AuditService } from '../audit/audit.service';
import { ClustersService } from '../clusters/clusters.service';
import { AdminGuard } from '../core/admin.guard';
import { EventsService } from '../core/events.service';
import { HandoffService } from './handoff.service';

export class HandoffDto {
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  serviceId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

@Controller('handoff')
@UseGuards(AdminGuard)
export class HandoffController {
  constructor(
    private readonly handoff: HandoffService,
    private readonly clusters: ClustersService,
    private readonly audit: AuditService,
    private readonly events: EventsService,
  ) {}

  /** Службы, подсказка по категории, черновик письма и история передач. */
  @Get('clusters/:id')
  overview(@Param('id', ParseIntPipe) id: number) {
    return this.handoff.overview(id);
  }

  /** Передать инцидент в службу. Если доставка удалась, «открыт» становится «в работе». */
  @Post('clusters/:id')
  async send(@Param('id', ParseIntPipe) id: number, @Body() dto: HandoffDto, @Req() req: Request) {
    const actor = this.audit.actorFrom(req);
    const result = await this.handoff.send(id, dto.serviceId, dto.note, actor);

    const action = result.recordedOnly ? 'handoff_recorded' : result.delivered ? 'handoff_sent' : 'handoff_failed';
    this.audit.log(req, action, 'cluster', id, {
      service: result.serviceName,
      channels: result.results,
      note: dto.note?.trim() || undefined,
    });

    let movedToInProgress = false;
    if (result.delivered && this.clusters.getStatus(id) === 'open') {
      this.clusters.setStatus(id, 'in_progress');
      this.audit.log(req, 'cluster_status', 'cluster', id, { from: 'open', to: 'in_progress', reason: 'передано в службу' });
      movedToInProgress = true;
    }
    this.events.emit('cluster', { id });

    return { ...result, movedToInProgress, history: this.handoff.history(id) };
  }
}