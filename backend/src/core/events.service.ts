import { Injectable, MessageEvent } from '@nestjs/common';
import { Observable, Subject, interval, map, merge } from 'rxjs';

export interface AppEvent {
  type: 'complaint' | 'cluster';
  data: Record<string, unknown>;
}

/** Рассылает события панели администрации через SSE (GET /api/stream). */
@Injectable()
export class EventsService {
  private readonly bus = new Subject<AppEvent>();

  emit(type: AppEvent['type'], data: Record<string, unknown>): void {
    this.bus.next({ type, data });
  }

  stream(): Observable<MessageEvent> {
    const events = this.bus.pipe(map((e): MessageEvent => ({ type: e.type, data: e.data })));
    // Раз в 25 секунд шлём ping, чтобы прокси не закрывали соединение.
    const ping = interval(25_000).pipe(map((): MessageEvent => ({ type: 'ping', data: {} })));
    return merge(events, ping);
  }
}
