import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PrismaClient } from '@/db/generated/client/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockDeep, type DeepMockProxy } from 'vitest-mock-extended';
import { InvitationService } from '@/modules/invitation/invitation.service';
import { EncryptionUtil } from '@/utils/encryption.util';

const orgId = '11111111-1111-4111-8111-111111111111';
const invitation = {
  id: '33333333-3333-4333-8333-333333333333',
  orgId,
  email: 'staff@pharma.test',
  role: 'org_staff' as const,
  tokenHash: 'hashed-token',
  expiresAt: new Date(Date.now() + 60_000),
  status: 'pending' as const,
  invitedById: 'user-1',
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('InvitationService', () => {
  let prisma: DeepMockProxy<PrismaClient>;
  let encryption: {
    randomString: ReturnType<typeof vi.fn>;
    createHash: ReturnType<typeof vi.fn>;
    hashPassword: ReturnType<typeof vi.fn>;
  };
  let service: InvitationService;

  beforeEach(() => {
    prisma = mockDeep<PrismaClient>();
    prisma.$transaction.mockImplementation((callback) =>
      typeof callback === 'function' ? callback(prisma) : Promise.all(callback),
    );
    encryption = {
      randomString: vi.fn().mockReturnValue('plain-invitation-token-0123456789'),
      createHash: vi.fn().mockReturnValue('hashed-token'),
      hashPassword: vi.fn().mockResolvedValue('hashed-password'),
    };
    service = new InvitationService(
      prisma as never,
      encryption as unknown as EncryptionUtil,
      { record: vi.fn() } as never,
    );
  });

  it('creates an inactive account and returns the invitation token once', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.invitation.create.mockResolvedValue(invitation as never);

    const created = await service.create({
      orgId,
      email: 'Staff@Pharma.Test',
      role: 'org_staff',
      invitedById: 'user-1',
    });

    expect(prisma.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        email: 'staff@pharma.test',
        role: 'org_staff',
        isActive: false,
      }),
    });
    expect(created?.token).toBe('plain-invitation-token-0123456789');
    expect(created).not.toHaveProperty('tokenHash');
  });

  it('refuses to invite someone who is already an active member', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'user-2' } as never);
    prisma.membership.findUnique.mockResolvedValue({ isActive: true } as never);

    await expect(
      service.create({
        orgId,
        email: 'staff@pharma.test',
        role: 'org_staff',
        invitedById: 'user-1',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.invitation.create).not.toHaveBeenCalled();
  });

  it('rejects a revoked invitation without revealing the token', async () => {
    prisma.invitation.findUnique.mockResolvedValue({
      ...invitation,
      status: 'revoked',
    } as never);

    await expect(
      service.accept({ token: 'plain-invitation-token-0123456789' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('marks a pending invitation expired when the deadline has passed', async () => {
    prisma.invitation.findUnique.mockResolvedValue({
      ...invitation,
      expiresAt: new Date(Date.now() - 1_000),
    } as never);

    await expect(
      service.accept({ token: 'plain-invitation-token-0123456789' }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(prisma.invitation.update).toHaveBeenCalledWith({
      where: { id: invitation.id },
      data: { status: 'expired' },
    });
  });

  it('refuses to revoke an invitation that is no longer pending', async () => {
    prisma.invitation.findFirst.mockResolvedValue({
      ...invitation,
      status: 'accepted',
    } as never);

    await expect(
      service.revoke(orgId, invitation.id, 'user-1'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('requires the signed-in user email to match the invitation', async () => {
    prisma.invitation.findUnique.mockResolvedValue(invitation as never);
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-9',
      email: 'other@pharma.test',
      isActive: true,
    } as never);

    await expect(
      service.accept(
        { token: 'plain-invitation-token-0123456789' },
        'user-9',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
