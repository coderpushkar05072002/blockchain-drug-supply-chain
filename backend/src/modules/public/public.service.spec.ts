import { NotFoundException } from '@nestjs/common';
import { PrismaClient } from '@/db/generated/client/client';
import { beforeEach, describe, expect, it } from 'vitest';
import { mockDeep, type DeepMockProxy } from 'vitest-mock-extended';
import { PUBLIC_VERIFICATION_DISCLAIMER } from '@/common/constants/supply-chain';
import { PublicService } from '@/modules/public/public.service';

describe('PublicService', () => {
  let prisma: DeepMockProxy<PrismaClient>;
  let service: PublicService;

  beforeEach(() => {
    prisma = mockDeep<PrismaClient>();
    service = new PublicService(prisma as never);
  });

  it('returns not found when neither a QR code nor a batch number matches', async () => {
    prisma.qrRecord.findUnique.mockResolvedValue(null);
    prisma.batch.findFirst.mockResolvedValue(null);

    await expect(service.verify('MISSING')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns approved public fields and the latest condition outcome', async () => {
    prisma.qrRecord.findUnique.mockResolvedValue(null);
    prisma.batch.findFirst.mockResolvedValue({
      batchNo: 'BATCH-001',
      status: 'approved',
      manufactureDate: new Date('2026-01-01T00:00:00.000Z'),
      expiryDate: new Date('2027-01-01T00:00:00.000Z'),
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-02-01T00:00:00.000Z'),
      drug: { name: 'Sample Tablet' },
      manufacturerOrg: {
        name: 'Maker Labs',
        type: 'manufacturer',
        licenseNo: 'MFG-SECRET',
        walletAddress: '0xsecret',
      },
      conditionReadings: [{ result: { result: 'unsafe' } }],
      custodyTransfers: [
        {
          fromOrgId: 'maker',
          transferredAt: new Date('2026-01-15T00:00:00.000Z'),
          toOrg: { type: 'distributor', name: 'Hidden Distributor', licenseNo: 'DST-SECRET' },
        },
      ],
    } as never);

    const verification = await service.verify('BATCH-001');

    expect(verification).toEqual(
      expect.objectContaining({
        productName: 'Sample Tablet',
        batchNo: 'BATCH-001',
        manufacturer: { name: 'Maker Labs', type: 'manufacturer' },
        conditionStatus: 'unsafe',
        disclaimer: PUBLIC_VERIFICATION_DISCLAIMER,
      }),
    );
    expect(verification.journey).toEqual([
      expect.objectContaining({ type: 'manufacturer' }),
      expect.objectContaining({ type: 'distributor' }),
    ]);
    expect(JSON.stringify(verification)).not.toContain('SECRET');
    expect(verification.journey[1]).not.toHaveProperty('name');
  });
});
