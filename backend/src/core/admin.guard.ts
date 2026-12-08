import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import * as crypto from 'node:crypto';
import type { Request } from 'express';
import { AppConfigService } from './app-config.service';

const sha = (s: string) => crypto.createHash('sha256').update(s).digest();

/**
 * Защита методов администрации. Токен берётся из заголовка X-Admin-Token
 * (для SSE из параметра ?token=, потому что EventSource не умеет заголовки).
 * Если ADMIN_TOKEN не задан, доступ открыт: так удобнее при разработке.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly config: AppConfigService) {}

  canActivate(ctx: ExecutionContext): boolean {
    const expected = this.config.adminToken;
    if (!expected) return true;
    const req = ctx.switchToHttp().getRequest<Request>();
    const header = req.headers['x-admin-token'];
    const fromQuery = typeof req.query.token === 'string' ? req.query.token : '';
    const given = (Array.isArray(header) ? header[0] : header) || fromQuery || '';
    if (!crypto.timingSafeEqual(sha(given), sha(expected))) {
      throw new UnauthorizedException('Нужен токен администратора');
    }
    return true;
  }
}
