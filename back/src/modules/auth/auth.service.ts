import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { User } from '@prisma/client';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type {
  AuthenticatedUser,
  AuthTokensResponse,
  AuthUserResponse,
} from './auth.types.js';

const DEFAULT_ACCESS_SECRET =
  'music-lab-dev-access-secret-change-in-production-32b';
const DEFAULT_REFRESH_SECRET =
  'music-lab-dev-refresh-secret-change-in-production-32b';

interface RefreshPayload {
  sub?: string;
  type?: string;
  jti?: string;
}

function tokenTtlSeconds(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function passwordsMatch(expected: string, provided: string): boolean {
  const expectedBuffer = Buffer.from(expected);
  const providedBuffer = Buffer.from(provided);
  if (expectedBuffer.length !== providedBuffer.length) return false;
  return timingSafeEqual(expectedBuffer, providedBuffer);
}

@Injectable()
export class AuthService {
  private readonly accessSecret =
    process.env.JWT_ACCESS_SECRET || DEFAULT_ACCESS_SECRET;
  private readonly refreshSecret =
    process.env.JWT_REFRESH_SECRET || DEFAULT_REFRESH_SECRET;
  private readonly accessTtlSeconds = tokenTtlSeconds(
    process.env.JWT_ACCESS_TTL_SECONDS,
    15 * 60,
  );
  private readonly refreshTtlSeconds = tokenTtlSeconds(
    process.env.JWT_REFRESH_TTL_SECONDS,
    30 * 24 * 60 * 60,
  );

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(
    emailInput: unknown,
    passwordInput: unknown,
  ): Promise<AuthTokensResponse> {
    if (
      typeof emailInput !== 'string' ||
      typeof passwordInput !== 'string' ||
      !emailInput.trim() ||
      !passwordInput
    ) {
      throw new BadRequestException('Укажите email и пароль');
    }
    const email = emailInput.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    // Passwords are intentionally stored as plain text for now.
    if (!user || !passwordsMatch(user.password, passwordInput)) {
      throw new UnauthorizedException('Неверный email или пароль');
    }
    return this.issueTokens(user);
  }

  async refresh(refreshTokenInput: unknown): Promise<AuthTokensResponse> {
    if (typeof refreshTokenInput !== 'string' || !refreshTokenInput) {
      throw new UnauthorizedException('Недействительный refresh token');
    }
    const refreshToken = refreshTokenInput;
    const payload = await this.verifyRefreshToken(refreshToken);
    const tokenId = payload.jti;
    const userId = payload.sub;
    if (!tokenId || !userId) {
      throw new UnauthorizedException('Недействительный refresh token');
    }

    const stored = await this.prisma.refreshToken.findUnique({
      where: { id: tokenId },
    });
    if (!stored || stored.userId !== userId) {
      throw new UnauthorizedException('Недействительный refresh token');
    }
    if (stored.revokedAt) {
      // A spent token came back: treat it as theft and revoke the family.
      await this.revokeAllForUser(userId);
      throw new UnauthorizedException('Недействительный refresh token');
    }
    if (stored.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException('Срок действия refresh token истёк');
    }
    if (stored.tokenHash !== hashToken(refreshToken)) {
      throw new UnauthorizedException('Недействительный refresh token');
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('Недействительный refresh token');
    }

    const revoked = await this.prisma.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (revoked.count === 0) {
      await this.revokeAllForUser(userId);
      throw new UnauthorizedException('Недействительный refresh token');
    }

    return this.issueTokens(user);
  }

  async logout(
    userId: string,
    refreshTokenInput: unknown,
  ): Promise<void> {
    if (typeof refreshTokenInput === 'string' && refreshTokenInput) {
      await this.prisma.refreshToken.updateMany({
        where: {
          userId,
          tokenHash: hashToken(refreshTokenInput),
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });
      return;
    }
    await this.revokeAllForUser(userId);
  }

  async verifyAccessToken(token: string): Promise<AuthenticatedUser> {
    let payload: RefreshPayload;
    try {
      payload = await this.jwt.verifyAsync<RefreshPayload>(token, {
        secret: this.accessSecret,
      });
    } catch {
      throw new UnauthorizedException('Недействительный или истёкший токен');
    }
    if (payload.type !== 'access' || !payload.sub) {
      throw new UnauthorizedException('Недействительный или истёкший токен');
    }
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, role: true },
    });
    if (!user) {
      throw new UnauthorizedException('Недействительный или истёкший токен');
    }
    return user;
  }

  toPublicUser(user: Pick<User, 'id' | 'email' | 'role'>): AuthUserResponse {
    return {
      id: user.id,
      email: user.email,
      role: user.role,
    };
  }

  private async verifyRefreshToken(token: string): Promise<RefreshPayload> {
    try {
      const payload = await this.jwt.verifyAsync<RefreshPayload>(token, {
        secret: this.refreshSecret,
      });
      if (payload.type !== 'refresh') throw new Error('wrong token type');
      return payload;
    } catch {
      throw new UnauthorizedException('Недействительный refresh token');
    }
  }

  private async issueTokens(
    user: Pick<User, 'id' | 'email' | 'role'>,
  ): Promise<AuthTokensResponse> {
    const tokenId = randomUUID();
    const refreshToken = await this.jwt.signAsync(
      { sub: user.id, type: 'refresh', jti: tokenId },
      { secret: this.refreshSecret, expiresIn: this.refreshTtlSeconds },
    );
    await this.prisma.refreshToken.create({
      data: {
        id: tokenId,
        userId: user.id,
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + this.refreshTtlSeconds * 1000),
      },
    });
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, type: 'access' },
      { secret: this.accessSecret, expiresIn: this.accessTtlSeconds },
    );
    return {
      accessToken,
      refreshToken,
      expiresIn: this.accessTtlSeconds,
      tokenType: 'Bearer',
      user: this.toPublicUser(user),
    };
  }

  private async revokeAllForUser(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
