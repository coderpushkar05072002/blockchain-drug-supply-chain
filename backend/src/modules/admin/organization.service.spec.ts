import { NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@/db/generated/client/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockDeep, type DeepMockProxy } from 'vitest-mock-extended';
import { OrganizationAdminService } from '@/modules/admin/organization.service';

const org = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Maker Labs',
  type: 'manufacturer' as const,
  status: 'pending' as const,
  licenseNo: 'MFG-001',
  walletAddress: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

describe('OrganizationAdminService', () => {
  let prisma: DeepMockProxy<PrismaClient>;
  let invitations: { create: ReturnType<typeof vi.fn> };
  let compliance: { record: ReturnType<typeof vi.fn> };
  let service: OrganizationAdminService;

  beforeEach(() => {
    prisma = mockDeep<PrismaClient>();
    prisma.$transaction.mockImplementation((callback) =>
      typeof callback === 'function' ? callback(prisma) : Promise.all(callback),
    );
    invitations = { create: vi.fn() };
    compliance = { record: vi.fn() };
    service = new OrganizationAdminService(
      prisma as never,
      compliance as never,
      invitations as never,
    );
  });

  it('creates an organization and audits the platform action', async () => {
    prisma.organization.create.mockResolvedValue(org as never);

    const created = await service.create('admin-1', {
      name: 'Maker Labs',
      type: 'manufacturer',
      licenseNo: 'MFG-001',
      walletAddress: '0xabc123',
    });

    expect(created).toEqual(expect.objectContaining({ id: org.id, status: 'pending' }));
    expect(compliance.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({ event: 'organization.created', entityId: org.id }),
    );
  });

  it('does not invite an admin for an organization that does not exist', async () => {
    prisma.organization.findUnique.mockResolvedValue(null);

    await expect(
      service.assignAdmin('admin-1', org.id, { email: 'maker@pharma.test' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(invitations.create).not.toHaveBeenCalled();
  });

  it('assigns an organization admin without a platform role', async () => {
    prisma.organization.findUnique.mockResolvedValue(org as never);
    invitations.create.mockResolvedValue({ id: 'invite-1', role: 'org_admin' });

    await service.assignAdmin('admin-1', org.id, { email: 'maker@pharma.test' });

    expect(invitations.create).toHaveBeenCalledWith({
      orgId: org.id,
      email: 'maker@pharma.test',
      role: 'org_admin',
      invitedById: 'admin-1',
    });
  });
});
