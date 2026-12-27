import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service.js';

function createAuthFixture() {
  const user = {
    id: 'user-1',
    email: 'user@gmail.com',
    password: 'user',
    role: 'USER' as const,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const storedTokens = new Map<string, Record<string, any>>();
  const prisma = {
    user: {
      findUnique: vi.fn(
        async ({
          where,
          select,
        }: {
          where: { id?: string; email?: string };
          select?: Record<string, boolean>;
        }) => {
          const found = where.email
            ? where.email === user.email
              ? user
              : null
            : where.id === user.id
              ? user
              : null;
          if (!found || !select) return found;
          return Object.fromEntries(
            Object.keys(select).map((key) => [key, found[key as keyof typeof found]]),
          );
        },
      ),
    },
    refreshToken: {
      create: vi.fn(async ({ data }: { data: Record<string, any> }) => {
        storedTokens.set(data.id, { ...data, revokedAt: null });
        return data;
      }),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
        storedTokens.get(where.id) ?? null,
      ),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id?: string; userId?: string; tokenHash?: string; revokedAt?: null };
          data: { revokedAt: Date };
        }) => {
          let count = 0;
          for (const token of storedTokens.values()) {
            if (token.revokedAt) continue;
            if (where.id && token.id !== where.id) continue;
            if (where.userId && token.userId !== where.userId) continue;
            if (where.tokenHash && token.tokenHash !== where.tokenHash) continue;
            token.revokedAt = data.revokedAt;
            count += 1;
          }
          return { count };
        },
      ),
    },
  };
  const service = new AuthService(prisma as never, new JwtService());
  return { service, prisma, storedTokens };
}

describe('AuthService', () => {
  it('logs in with the plaintext password and issues both tokens', async () => {
    const { service } = createAuthFixture();

    const result = await service.login('user@gmail.com', 'user');

    expect(result.user).toEqual({ id: 'user-1', email: 'user@gmail.com', role: 'USER' });
    expect(result.accessToken).toBeTruthy();
    expect(result.refreshToken).toBeTruthy();
    expect(await service.verifyAccessToken(result.accessToken)).toEqual(result.user);
  });

  it('rejects a wrong password', async () => {
    const { service } = createAuthFixture();
    await expect(service.login('user@gmail.com', 'wrong')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rotates refresh tokens and revokes reuse of a spent token', async () => {
    const { service, prisma } = createAuthFixture();
    const first = await service.login('user@gmail.com', 'user');

    const second = await service.refresh(first.refreshToken);
    expect(second.refreshToken).not.toBe(first.refreshToken);

    await expect(service.refresh(first.refreshToken)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'user-1', revokedAt: null },
      }),
    );
    await expect(service.refresh(second.refreshToken)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('logs out by revoking the provided refresh token', async () => {
    const { service, prisma } = createAuthFixture();
    const session = await service.login('user@gmail.com', 'user');

    await service.logout('user-1', session.refreshToken);

    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: {
        userId: 'user-1',
        tokenHash: expect.any(String),
        revokedAt: null,
      },
      data: { revokedAt: expect.any(Date) },
    });
    await expect(service.refresh(session.refreshToken)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
