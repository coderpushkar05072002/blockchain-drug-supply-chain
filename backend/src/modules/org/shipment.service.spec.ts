import { ConflictException, ForbiddenException } from '@nestjs/common';
import { PrismaClient } from '@/db/generated/client/client';
import { beforeEach, describe, expect, it } from 'vitest';
import { mockDeep, type DeepMockProxy } from 'vitest-mock-extended';
import { ShipmentService } from '@/modules/org/shipment.service';
import { IOrgContext } from '@/types/org.type';

const org = {
  id: '33333333-3333-4333-8333-333333333333',
  name: 'Retail',
  type: 'retailer',
  status: 'approved',
  licenseNo: 'LIC-2',
  walletAddress: null,
} satisfies IOrgContext['org'];

describe('ShipmentService', () => {
  let prisma: DeepMockProxy<PrismaClient>;
  let service: ShipmentService;

  beforeEach(() => {
    prisma = mockDeep<PrismaClient>();
    prisma.$transaction.mockImplementation((callback) =>
      typeof callback === 'function' ? callback(prisma) : Promise.all(callback),
    );
    service = new ShipmentService(prisma as never, {} as never, {} as never);
  });

  it('does not transfer custody when the received quantity does not match', async () => {
    prisma.shipment.findUnique.mockResolvedValue({
      id: 'shipment-1',
      status: 'in_transit',
      toOrgId: org.id,
      quantity: 20,
      batch: { drug: null, ownerOrgId: 'other' },
    } as never);

    await expect(
      service.receive('user-1', org, 'shipment-1', { receivedQuantity: 18 }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.batch.update).not.toHaveBeenCalled();
  });

  it('allows only the intended receiver to report a mismatch', async () => {
    prisma.shipment.findUnique.mockResolvedValue({
      id: 'shipment-1',
      status: 'in_transit',
      toOrgId: 'other-org',
      quantity: 20,
    } as never);

    await expect(
      service.mismatch('user-1', org, 'shipment-1', {
        receivedQuantity: 18,
        type: 'shortage',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
