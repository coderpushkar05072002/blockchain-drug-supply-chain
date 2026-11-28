import { NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@/db/generated/client/client';
import { beforeEach, describe, expect, it } from 'vitest';
import { mockDeep, type DeepMockProxy } from 'vitest-mock-extended';
import { PlatformService } from '@/modules/admin/platform.service';

const user = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'admin@pharma.test',
  password: 'hashed',
  name: 'Admin',
  role: 'super_admin' as const,
  isActive: true,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

describe('PlatformService', () => {
  let prisma: DeepMockProxy<PrismaClient>;
  let service: PlatformService;

  beforeEach(() => {
    prisma = mockDeep<PrismaClient>();
    prisma.$transaction.mockImplementation((ops) => Promise.all(ops as never));
    service = new PlatformService(prisma as never, {} as never);
  });

  it('summarizes organizations, users, batches, shipments, and open alerts', async () => {
    prisma.organization.count
      .mockResolvedValueOnce(4)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(1);
    prisma.user.count.mockResolvedValueOnce(6).mockResolvedValueOnce(5);
    prisma.batch.count.mockResolvedValue(3);
    prisma.shipment.count.mockResolvedValue(2);
    prisma.alert.count.mockResolvedValue(1);

    const dashboard = await service.dashboard();

    expect(dashboard).toEqual({
      organizations: { total: 4, pending: 1, approved: 2, suspended: 1 },
      users: { total: 6, active: 5 },
      batches: { total: 3 },
      shipments: { inTransit: 2 },
      alerts: { open: 1 },
    });
  });

  it('lists active users without password hashes', async () => {
    prisma.user.findMany.mockResolvedValue([user] as never);
    prisma.user.count.mockResolvedValue(1);

    const page = await service.users({
      page: 1,
      limit: 20,
      sort: 'desc',
      sortOn: 'createdAt',
      isActive: true,
      q: undefined,
    });

    expect(prisma.user.findMany).toHaveBeenCalledWith(
  expect.objectContaining({
    where: {
      isActive: true,
      role: {
        not: 'super_admin',
      },
    },
  }),
);
    expect(page.items[0]).toEqual(expect.objectContaining({ email: user.email }));
    expect(page.items[0]).not.toHaveProperty('password');
    expect(page.pagination?.total).toBe(1);
  });

  it('returns not found for a missing batch', async () => {
    prisma.batch.findUnique.mockResolvedValue(null);

    await expect(service.batch('missing')).rejects.toBeInstanceOf(NotFoundException);
  });
});
