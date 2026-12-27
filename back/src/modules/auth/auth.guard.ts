import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthService } from './auth.service.js';
import { IS_PUBLIC_KEY, type RequestWithUser } from './decorators.js';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authService: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const header = request.headers.authorization;
    const rawHeader = Array.isArray(header) ? header[0] : header;
    const token = rawHeader?.startsWith('Bearer ')
      ? rawHeader.slice(7).trim()
      : '';
    if (!token) {
      throw new UnauthorizedException('Требуется авторизация');
    }
    request.user = await this.authService.verifyAccessToken(token);
    return true;
  }
}
