import { Controller, Get, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../core/admin.guard';
import { AlertsService } from './alerts.service';

@Controller('alerts')
@UseGuards(AdminGuard)
export class AlertsController {
  constructor(private readonly alerts: AlertsService) {}

  /** Нарастающие проблемы: то, что система показывает как «Emerging issue detected». */
  @Get()
  list() {
    return this.alerts.detect();
  }
}
