import { Controller, MessageEvent, Sse, UseGuards } from '@nestjs/common';
import { Observable } from 'rxjs';
import { AdminGuard } from '../core/admin.guard';
import { EventsService } from '../core/events.service';

@Controller()
export class EventsController {
  constructor(private readonly events: EventsService) {}

  /** Поток событий (SSE): панель обновляется сразу, как только пришло обращение. */
  @Sse('stream')
  @UseGuards(AdminGuard)
  stream(): Observable<MessageEvent> {
    return this.events.stream();
  }
}
