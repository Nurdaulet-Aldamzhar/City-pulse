import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../core/admin.guard';
import { SlaService } from './sla.service';

@Controller('stats')
@UseGuards(AdminGuard)
export class SlaController {
  constructor(private readonly sla: SlaService) {}

  /** Сроки решения и просрочки. ?hours=720 задаёт период для решённых инцидентов. */
  @Get('sla')
  report(@Query() q: { hours?: string }) {
    return this.sla.report(q);
  }
}