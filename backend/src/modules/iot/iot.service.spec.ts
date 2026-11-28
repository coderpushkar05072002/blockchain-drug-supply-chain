import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@/db/generated/client/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockDeep, type DeepMockProxy } from 'vitest-mock-extended';
import { IotService } from '@/modules/iot/iot.service';

const drug = {
  id: 'drug-1',
  tempMin: new Prisma.Decimal(2),
  tempMax: new Prisma.Decimal(8),
  humidityMin: new Prisma.Decimal(30),
  humidityMax: new Prisma.Decimal(60),
};

describe('IotService', () => {
  let prisma: DeepMockProxy<PrismaClient>;
  let service: IotService;
  const compliance = { openAlert: vi.fn() };

  beforeEach(() => {
    prisma = mockDeep<PrismaClient>();
    prisma.$transaction.mockImplementation((callback) =>
      typeof callback === 'function' ? callback(prisma) : Promise.all(callback),
    );
    compliance.openAlert.mockReset();
    service = new IotService(prisma as never, compliance as never);
  });

  describe('createReading', () => {
    it('throws NotFoundException when batch does not exist', async () => {
      prisma.batch.findUnique.mockResolvedValue(null);

      await expect(
        service.createReading({
          sensor_id: 'DHT22_001',
          batchNo: 'NONEXISTENT',
          temperature: 25.5,
          humidity: 60.2,
        }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('throws ConflictException when batch has no drug thresholds', async () => {
      prisma.batch.findUnique.mockResolvedValue({
        batchNo: 'BATCH-001',
        drug: null,
      } as never);

      await expect(
        service.createReading({
          sensor_id: 'DHT22_001',
          batchNo: 'BATCH-001',
          temperature: 5,
          humidity: 45,
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('creates a safe reading when within drug thresholds', async () => {
      prisma.batch.findUnique.mockResolvedValue({
        batchNo: 'BATCH-001',
        ownerOrgId: 'org-1',
        id: 'batch-1',
        drug,
      } as never);
      prisma.iotReading.create.mockResolvedValue({
        id: 'reading-1',
        sensorId: 'DHT22_001',
        batchNo: 'BATCH-001',
        temperature: 5,
        humidity: 45,
        latitude: null,
        longitude: null,
        result: 'safe',
        thresholdRef: 'temp:2-8;humidity:30-60',
        breachRef: null,
        recordedAt: new Date('2026-11-21T10:00:00Z'),
      } as never);

      const result = await service.createReading({
        sensor_id: 'DHT22_001',
        batchNo: 'BATCH-001',
        temperature: 5,
        humidity: 45,
      });

      expect(result).toMatchObject({
        id: 'reading-1',
        sensorId: 'DHT22_001',
        batchNo: 'BATCH-001',
        temperature: 5,
        humidity: 45,
        result: 'safe',
      });
      expect(prisma.iotReading.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            result: 'safe',
            breachRef: null,
          }),
        }),
      );
    });

    it('marks reading unsafe when temperature breaches thresholds and opens alert', async () => {
      prisma.batch.findUnique.mockResolvedValue({
        batchNo: 'BATCH-001',
        ownerOrgId: 'org-1',
        id: 'batch-1',
        drug,
      } as never);
      prisma.iotReading.create.mockResolvedValue({
        id: 'reading-2',
        sensorId: 'DHT22_001',
        batchNo: 'BATCH-001',
        temperature: 25.5,
        humidity: 45,
        latitude: null,
        longitude: null,
        result: 'unsafe',
        thresholdRef: 'temp:2-8;humidity:30-60',
        breachRef: 'temperature',
        recordedAt: new Date('2026-11-21T10:00:00Z'),
      } as never);
      prisma.alert.findFirst.mockResolvedValue(null);

      await service.createReading({
        sensor_id: 'DHT22_001',
        batchNo: 'BATCH-001',
        temperature: 25.5,
        humidity: 45,
      });

      expect(prisma.iotReading.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            result: 'unsafe',
            breachRef: 'temperature',
          }),
        }),
      );
      expect(compliance.openAlert).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          type: 'condition_breach',
          entityId: 'batch-1',
          recipientOrgId: 'org-1',
        }),
      );
    });

    it('stores location when provided', async () => {
      prisma.batch.findUnique.mockResolvedValue({
        batchNo: 'BATCH-001',
        ownerOrgId: 'org-1',
        id: 'batch-1',
        drug,
      } as never);
      prisma.iotReading.create.mockResolvedValue({
        id: 'reading-3',
        sensorId: 'DHT22_001',
        batchNo: 'BATCH-001',
        temperature: 5,
        humidity: 45,
        latitude: 28.6139,
        longitude: 77.209,
        result: 'safe',
        thresholdRef: 'temp:2-8;humidity:30-60',
        breachRef: null,
        recordedAt: new Date('2026-11-21T10:00:00Z'),
      } as never);

      const result = await service.createReading({
        sensor_id: 'DHT22_001',
        batchNo: 'BATCH-001',
        temperature: 5,
        humidity: 45,
        location: { latitude: 28.6139, longitude: 77.209 },
      });

      expect(result.latitude).toBe(28.6139);
      expect(result.longitude).toBe(77.209);
    });
  });

  describe('listAll', () => {
    it('returns latest readings with pagination when no date filter', async () => {
      prisma.iotReading.findMany.mockResolvedValue([
        {
          id: 'reading-1',
          sensorId: 'DHT22_001',
          batchNo: 'BATCH-001',
          temperature: 25.5,
          humidity: 60.2,
          latitude: null,
          longitude: null,
          result: 'unsafe',
          thresholdRef: 'temp:2-8;humidity:30-60',
          breachRef: 'temperature,humidity',
          recordedAt: new Date('2026-11-21T10:00:00Z'),
        },
      ] as never);
      prisma.iotReading.count.mockResolvedValue(1);

      const result = await service.listAll({
        page: 1,
        limit: 50,
        sort: 'desc',
      });

      expect(result.items).toHaveLength(1);
      expect(result.items[0].result).toBe('unsafe');
      expect(result.pagination?.total).toBe(1);
      expect(result.dateRange).toEqual({ from: null, to: null });
      expect(prisma.iotReading.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {},
          orderBy: { recordedAt: 'desc' },
        }),
      );
    });

    it('applies only startDate when endDate is omitted', async () => {
      const startDate = new Date('2026-11-01T00:00:00Z');
      prisma.iotReading.findMany.mockResolvedValue([]);
      prisma.iotReading.count.mockResolvedValue(0);

      await service.listAll({
        page: 1,
        limit: 50,
        sort: 'desc',
        startDate,
      });

      expect(prisma.iotReading.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            recordedAt: { gte: startDate },
          },
        }),
      );
    });

    it('applies only endDate when startDate is omitted', async () => {
      const endDate = new Date('2026-11-15T23:59:59Z');
      prisma.iotReading.findMany.mockResolvedValue([]);
      prisma.iotReading.count.mockResolvedValue(0);

      await service.listAll({
        page: 1,
        limit: 50,
        sort: 'desc',
        endDate,
      });

      expect(prisma.iotReading.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            recordedAt: { lte: endDate },
          },
        }),
      );
    });

    it('filters by sensorId when provided', async () => {
      prisma.iotReading.findMany.mockResolvedValue([]);
      prisma.iotReading.count.mockResolvedValue(0);

      await service.listAll({
        page: 1,
        limit: 50,
        sort: 'desc',
        sensorId: 'DHT22_001',
      });

      expect(prisma.iotReading.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            sensorId: 'DHT22_001',
          }),
        }),
      );
    });
  });

  describe('listByOrg', () => {
    const orgId = '11111111-1111-4111-8111-111111111111';

    it('returns empty list when org has no related batches', async () => {
      prisma.batch.findMany.mockResolvedValue([]);

      const result = await service.listByOrg(orgId, {
        page: 1,
        limit: 50,
        sort: 'desc',
      });

      expect(result.items).toHaveLength(0);
      expect(result.pagination?.total).toBe(0);
      expect(prisma.iotReading.findMany).not.toHaveBeenCalled();
    });

    it('includes readings from batches returned by visibility rules', async () => {
      prisma.batch.findMany.mockResolvedValue([
        { batchNo: 'BATCH-MFG' },
        { batchNo: 'BATCH-SHIP' },
      ] as never);
      prisma.iotReading.findMany.mockResolvedValue([
        {
          id: 'r1',
          sensorId: 'S1',
          batchNo: 'BATCH-MFG',
          temperature: 25,
          humidity: 60,
          latitude: null,
          longitude: null,
          result: 'unsafe',
          thresholdRef: null,
          breachRef: 'temperature',
          recordedAt: new Date(),
        },
      ] as never);
      prisma.iotReading.count.mockResolvedValue(1);

      const result = await service.listByOrg(orgId, {
        page: 1,
        limit: 50,
        sort: 'desc',
      });

      expect(result.items).toHaveLength(1);
      expect(prisma.iotReading.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            batchNo: { in: ['BATCH-MFG', 'BATCH-SHIP'] },
          }),
        }),
      );
    });
  });

  describe('getByBatchNo', () => {
    it('throws NotFoundException when batch does not exist', async () => {
      prisma.batch.findUnique.mockResolvedValue(null);

      await expect(
        service.getByBatchNo('NONEXISTENT', {
          page: 1,
          limit: 50,
          sort: 'desc',
        }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('returns readings for a specific batch', async () => {
      prisma.batch.findUnique.mockResolvedValue({
        batchNo: 'BATCH-001',
      } as never);
      prisma.iotReading.findMany.mockResolvedValue([
        {
          id: 'r1',
          sensorId: 'DHT22_001',
          batchNo: 'BATCH-001',
          temperature: 25,
          humidity: 60,
          latitude: null,
          longitude: null,
          result: 'unsafe',
          thresholdRef: 'temp:2-8;humidity:30-60',
          breachRef: 'temperature',
          recordedAt: new Date(),
        },
      ] as never);
      prisma.iotReading.count.mockResolvedValue(1);

      const result = await service.getByBatchNo('BATCH-001', {
        page: 1,
        limit: 50,
        sort: 'desc',
      });

      expect(result.items).toHaveLength(1);
      expect(result.items[0].batchNo).toBe('BATCH-001');
      expect(result.items[0].result).toBe('unsafe');
      expect(result.dateRange).toEqual({ from: null, to: null });
    });
  });
});
