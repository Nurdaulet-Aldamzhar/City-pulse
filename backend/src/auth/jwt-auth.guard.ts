import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Request } from "express";

interface JwtPayload {
  sub: number;
  email: string;
}

export interface AuthenticatedRequest extends Request {
  user: JwtPayload;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;

    if (!authorization?.startsWith("Bearer ")) {
      throw new UnauthorizedException("Требуется авторизация.");
    }

    const token = authorization.slice(7);

    try {
      const payload = await this.jwt.verifyAsync<JwtPayload>(token);

      if (!payload.sub || !payload.email) {
        throw new UnauthorizedException("Недействительный токен.");
      }

      request.user = payload;
      return true;
    } catch {
      throw new UnauthorizedException("Сессия истекла. Войдите снова.");
    }
  }
}
