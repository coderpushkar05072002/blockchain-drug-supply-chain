import { ConflictException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@/db/generated/client/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockDeep, type DeepMockProxy } from 'vitest-mock-extended';
import { ConditionService } from '@/modules/org/condition.service';

const drug = {
  id: 'drug-1',
  skuCode: 'SKU-001',
  name: 'Sample Tablet',
  ownerOrgId: 'org-1',
  tempMin: new Prisma.Decimal(2),
  tempMax: new Prisma.Decimal(8),
  humidityMin: new Prisma.Decimal(30),
  humidityMax: new Prisma.Decimal(60),
  createdAt: new Date(),
  updatedAt: new Date(),
};

const batch = {
  id: 'batch-1',
  batchNo: 'BATCH-001',
  ownerOrgId: 'org-1',
  drug,
};

const reading = {
  id: 'reading-1',
  batchId: 'batch-1',
  shipmentId: null,
  temperature: 4,
  humidity: 40,
  recordedAt: new Date(),
  source: 'manual' as const,
  result: { result: 'safe' as const, thresholdRef: 'range', breachRef: null },
  recordedBy: null,
};

describe('ConditionService', () => {
  let prisma: DeepMockProxy<PrismaClient>;
  let compliance: {
    record: ReturnType<typeof vi.fn>;
    openAlert: ReturnType<typeof vi.fn>;
  };
  let service: ConditionService;

  beforeEach(() => {
    prisma = mockDeep<PrismaClient>();
    prisma.$transaction.mockImplementation((callback) =>
      typeof callback === 'function' ? callback(prisma) : Promise.all(callback),
    );
    prisma.conditionReading.create.mockResolvedValue(reading as never);
    compliance = { record: vi.fn(), openAlert: vi.fn() };
    service = new ConditionService(prisma as never, compliance as never);
  });

  it('refuses a reading when the product record is gone', async () => {
    await expect(
      service.record('user-1', {
        batch: { ...batch, drug: null } as never,
        temperature: 4,
        humidity: 40,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.conditionReading.create).not.toHaveBeenCalled();
  });

  it('stores a safe reading without opening an alert', async () => {
    const stored = await service.record('user-1', {
      batch: batch as never,
      temperature: 4,
      humidity: 40,
    });

    expect(prisma.conditionReading.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          result: {
            create: expect.objectContaining({
              result: 'safe',
              breachRef: null,
            }),
          },
        }),
      }),
    );
    expect(compliance.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({ event: 'condition.recorded' }),
    );
    expect(compliance.openAlert).not.toHaveBeenCalled();
    expect(stored?.result).toBe('safe');
  });

  it('opens a high-severity alert when a reading is forced unsafe', async () => {
    await service.record('user-1', {
      batch: batch as never,
      temperature: 4,
      humidity: 40,
      forceUnsafe: true,
      note: 'Pack seal broken',
    });

    expect(compliance.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({ event: 'condition.breach' }),
    );
    expect(compliance.openAlert).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        recipientOrgId: 'org-1',
        type: 'condition_breach',
        severity: 'high',
        entityId: 'batch-1',
      }),
    );
  });

  it('treats a value outside the product range as unsafe', async () => {
    await service.record('user-1', {
      batch: batch as never,
      temperature: 12,
      humidity: 40,
    });

    expect(prisma.conditionReading.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          result: {
            create: expect.objectContaining({
              result: 'unsafe',
              breachRef: 'temperature',
            }),
          },
        }),
      }),
    );
    expect(compliance.openAlert).toHaveBeenCalled();
  });
});
