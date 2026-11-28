import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { PrismaClient } from '@/db/generated/client/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockDeep, type DeepMockProxy } from 'vitest-mock-extended';
import { AuthService } from '@/modules/auth/auth.service';
import { EncryptionUtil } from '@/utils/encryption.util';

describe('AuthService', () => {
  let prisma: DeepMockProxy<PrismaClient>;
  let tokens: {
    comparePassword: ReturnType<typeof vi.fn>;
    signJwtToken: ReturnType<typeof vi.fn>;
    tokenExpiresInSeconds: ReturnType<typeof vi.fn>;
  };
  let service: AuthService;

  const user = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'admin@pharma-trace.com',
    password: 'hashed',
    name: 'Admin',
    role: 'super_admin' as const,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    prisma = mockDeep<PrismaClient>();
    tokens = {
      comparePassword: vi.fn(),
      signJwtToken: vi.fn().mockResolvedValue('access-token'),
      tokenExpiresInSeconds: vi.fn().mockReturnValue(3600),
    };
    service = new AuthService(
      prisma as unknown as ConstructorParameters<typeof AuthService>[0],
      tokens as unknown as EncryptionUtil,
      {} as ConstructorParameters<typeof AuthService>[2],
    );
  });

  it('rejects an unknown email without revealing which check failed', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(service.login('missing@pharma.test', 'Password@123')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(tokens.comparePassword).not.toHaveBeenCalled();
  });

  it('rejects an inactive account after the password matches', async () => {
    prisma.user.findUnique.mockResolvedValue({ ...user, isActive: false });
    tokens.comparePassword.mockResolvedValue(true);

    await expect(service.login(user.email, 'Password@123')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(tokens.signJwtToken).not.toHaveBeenCalled();
  });

  it('issues an access token that contains only the user id and role', async () => {
    prisma.user.findUnique.mockResolvedValue(user);
    tokens.comparePassword.mockResolvedValue(true);

    const session = await service.login(user.email, 'Password@123');

    expect(tokens.signJwtToken).toHaveBeenCalledWith({
      id: user.id,
      role: 'super_admin',
    });
    expect(session).toEqual(
      expect.objectContaining({
        accessToken: 'access-token',
        expiresIn: 3600,
      }),
    );
    expect(session).not.toHaveProperty('refreshToken');
    expect(session.user).toEqual(expect.objectContaining({ id: user.id }));
    expect(session.user).not.toHaveProperty('password');
  });

  it('rejects a profile lookup for an inactive account', async () => {
    prisma.user.findUnique.mockResolvedValue({ ...user, isActive: false });

    await expect(service.me(user.id)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
