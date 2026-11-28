import { ConflictException, ForbiddenException } from '@nestjs/common';
import { PrismaClient } from '@/db/generated/client/client';
import { beforeEach, describe, expect, it } from 'vitest';
import { mockDeep, type DeepMockProxy } from 'vitest-mock-extended';
import { TeamService } from '@/modules/org/team.service';
import { IOrgContext } from '@/types/org.type';

const org = {
  id: '44444444-4444-4444-8444-444444444444',
  name: 'Maker',
  type: 'manufacturer',
  status: 'approved',
  licenseNo: 'LIC-3',
  walletAddress: null,
} satisfies IOrgContext['org'];

describe('TeamService', () => {
  let prisma: DeepMockProxy<PrismaClient>;
  let service: TeamService;

  beforeEach(() => {
    prisma = mockDeep<PrismaClient>();
    service = new TeamService(prisma as never, {} as never, {} as never);
  });

  it('blocks a suspended organization from changing memberships', async () => {
    await expect(
      service.updateMember('user-1', { ...org, status: 'suspended' }, 'mem-1', {
        isActive: false,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('keeps the last active organization admin', async () => {
    prisma.membership.findFirst.mockResolvedValue({
      id: 'mem-1',
      userId: 'other-user',
      orgId: org.id,
      role: 'org_admin',
      isActive: true,
    } as never);
    prisma.membership.count.mockResolvedValue(1);

    await expect(
      service.updateMember('user-1', org, 'mem-1', {
        role: 'org_staff',
        isActive: undefined,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('does not let an admin change their own membership', async () => {
    prisma.membership.findFirst.mockResolvedValue({
      id: 'mem-1',
      userId: 'user-1',
      orgId: org.id,
      role: 'org_admin',
      isActive: true,
    } as never);

    await expect(
      service.updateMember('user-1', org, 'mem-1', { isActive: false }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
