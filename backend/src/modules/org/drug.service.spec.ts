import { NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@/db/generated/client/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockDeep, type DeepMockProxy } from 'vitest-mock-extended';
import { DrugService } from '@/modules/org/drug.service';

const orgId = '11111111-1111-4111-8111-111111111111';

const drug = {
  id: '22222222-2222-4222-8222-222222222222',
  skuCode: 'SKU-001',
  name: 'Sample Tablet',
  ownerOrgId: orgId,
  tempMin: 2,
  tempMax: 8,
  humidityMin: 30,
  humidityMax: 60,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-02T00:00:00.000Z'),
};

describe('DrugService', () => {
  let prisma: DeepMockProxy<PrismaClient>;
  let compliance: { record: ReturnType<typeof vi.fn> };
  let service: DrugService;

  beforeEach(() => {
    prisma = mockDeep<PrismaClient>();
    prisma.$transaction.mockImplementation((callback) =>
      typeof callback === 'function' ? callback(prisma) : Promise.all(callback),
    );
    compliance = { record: vi.fn() };
    service = new DrugService(prisma as never, compliance as never);
  });

  it('creates a product for the calling organization and records an audit event', async () => {
    prisma.drug.create.mockResolvedValue(drug as never);

    const created = await service.create('user-1', orgId, {
      skuCode: 'SKU-001',
      name: 'Sample Tablet',
      tempMin: 2,
      tempMax: 8,
      humidityMin: 30,
      humidityMax: 60,
    });

    expect(prisma.drug.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ skuCode: 'SKU-001', ownerOrgId: orgId }),
    });
    expect(compliance.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        orgId,
        event: 'drug.created',
        entityId: drug.id,
      }),
    );
    expect(created).toEqual(expect.objectContaining({ id: drug.id, name: 'Sample Tablet' }));
  });

  it('hides a product that belongs to another organization', async () => {
    prisma.drug.findFirst.mockResolvedValue(null);

    await expect(service.get(orgId, drug.id)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('records the deletion before removing the product', async () => {
    prisma.drug.findFirst.mockResolvedValue(drug as never);

    await service.remove('user-1', orgId, drug.id);

    expect(compliance.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({ event: 'drug.deleted', entityId: drug.id }),
    );
    expect(prisma.drug.delete).toHaveBeenCalledWith({ where: { id: drug.id } });
  });
});
