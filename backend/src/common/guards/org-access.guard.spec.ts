import {
  ExecutionContext,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaClient } from '@/db/generated/client/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockDeep, type DeepMockProxy } from 'vitest-mock-extended';
import { OrgMemberGuard } from '@/common/guards/org-member.guard';
import { OrgStatusGuard } from '@/common/guards/org-status.guard';
import { ORG_ID_HEADER } from '@/types/org.type';

const orgId = '55555555-5555-4555-8555-555555555555';

function context(request: Record<string, unknown>): ExecutionContext {
  return {
    getHandler: () => 'handler',
    getClass: () => 'class',
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('organization guards', () => {
  let prisma: DeepMockProxy<PrismaClient>;
  let reflector: { getAllAndOverride: ReturnType<typeof vi.fn> };
  let memberGuard: OrgMemberGuard;

  beforeEach(() => {
    prisma = mockDeep<PrismaClient>();
    reflector = { getAllAndOverride: vi.fn() };
    memberGuard = new OrgMemberGuard(
      reflector as unknown as Reflector,
      prisma as never,
    );
  });

  it('ignores routes that are not organization scoped', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    await expect(memberGuard.canActivate(context({}))).resolves.toBe(true);
  });

  it('loads an active membership and rejects a missing organization', async () => {
    reflector.getAllAndOverride.mockImplementation((key: string) => {
      if (key === 'Is_Public') return false;
      if (key === 'org_scoped') return true;
      return undefined;
    });
    prisma.organization.findUnique.mockResolvedValue(null);

    await expect(
      memberGuard.canActivate(
        context({
          user: { id: 'user-1', role: 'org_admin' },
          headers: { [ORG_ID_HEADER]: orgId },
        }),
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects an inactive membership', async () => {
    reflector.getAllAndOverride.mockImplementation((key: string) => {
      if (key === 'Is_Public') return false;
      if (key === 'org_scoped') return true;
      return undefined;
    });
    prisma.organization.findUnique.mockResolvedValue({
      id: orgId,
      name: 'Maker',
      type: 'manufacturer',
      status: 'approved',
      licenseNo: 'LIC',
      walletAddress: null,
    } as never);
    prisma.membership.findUnique.mockResolvedValue({
      id: 'mem-1',
      role: 'org_staff',
      isActive: false,
    } as never);

    await expect(
      memberGuard.canActivate(
        context({
          user: { id: 'user-1', role: 'org_staff' },
          headers: { [ORG_ID_HEADER]: orgId },
        }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('blocks supply-chain actions until the organization is approved', () => {
    const statusGuard = new OrgStatusGuard(reflector as unknown as Reflector);
    reflector.getAllAndOverride.mockImplementation((key: string) => {
      if (key === 'Is_Public') return false;
      if (key === 'requires_approved_org') return true;
      return undefined;
    });

    expect(() =>
      statusGuard.canActivate(
        context({
          orgContext: {
            org: { id: orgId, status: 'pending' },
            membership: { id: 'mem-1', role: 'org_admin', isActive: true },
          },
        }),
      ),
    ).toThrow(ForbiddenException);
  });
});
