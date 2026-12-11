import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../core/admin.guard';
import { AuditQuery, AuditService } from './audit.service';

@Controller('audit')
@UseGuards(AdminGuard)
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  /** ?action=cluster_status&entity=cluster&id=12&limit=50&offset=0 */
  @Get()
  list(@Query() query: AuditQuery) {
    return this.audit.list(query);
  }
}