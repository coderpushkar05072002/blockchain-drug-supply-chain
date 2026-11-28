import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/db/prisma.service';
import type {
  IotReadingBody,
  IotReadingsQuery,
} from '@/common/validation/iot.zod';
import { toIotReadingDto, type IotReadingDto } from '@/common/dto/iot.dto';
import { pageArgs, toPage } from '@/db/paginate';
import type { ApiPaginatedResponse } from '@/types/api.type';
import { evaluateThresholds } from '@/modules/org/condition.util';
import { visibleBatchWhere } from '@/modules/org/visibility';
import { ComplianceService } from '@/modules/_api/compliance.service';

export interface IotReadingsResponse extends ApiPaginatedResponse<IotReadingDto> {
  dateRange: { from: Date | null; to: Date | null };
}

function recordedAtFilter(query: IotReadingsQuery) {
  if (!query.startDate && !query.endDate) return undefined;
  return {
    ...(query.startDate ? { gte: query.startDate } : {}),
    ...(query.endDate ? { lte: query.endDate } : {}),
  };
}

function dateRangeFromQuery(query: IotReadingsQuery) {
  return {
    from: query.startDate ?? null,
    to: query.endDate ?? null,
  };
}

@Injectable()
export class IotService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly compliance: ComplianceService,
  ) {}

  async createReading(body: IotReadingBody): Promise<IotReadingDto> {
    const batch = await this.prisma.batch.findUnique({
      where: { batchNo: body.batchNo },
      include: { drug: true },
    });

    if (!batch) {
      throw new NotFoundException('Batch not found');
    }

    if (!batch.drug) {
      throw new ConflictException(
        'Product thresholds are not available for this batch',
      );
    }

    const evaluated = evaluateThresholds(
      batch.drug,
      body.temperature,
      body.humidity,
    );

    const reading = await this.prisma.$transaction(async (tx) => {
      const created = await tx.iotReading.create({
        data: {
          sensorId: body.sensor_id,
          batchNo: batch.batchNo,
          temperature: body.temperature,
          humidity: body.humidity,
          latitude: body.location?.latitude ?? null,
          longitude: body.location?.longitude ?? null,
          result: evaluated.result,
          thresholdRef: evaluated.thresholdRef,
          breachRef: evaluated.breachRef,
        },
      });

      if (evaluated.result === 'unsafe' && batch.ownerOrgId) {
        const existing = await tx.alert.findFirst({
          where: {
            recipientOrgId: batch.ownerOrgId,
            type: 'condition_breach',
            entityType: 'batch',
            entityId: batch.id,
            status: { in: ['open', 'acknowledged'] },
          },
        });
        if (!existing) {
          await this.compliance.openAlert(tx, {
            recipientOrgId: batch.ownerOrgId,
            type: 'condition_breach',
            severity: 'high',
            entityType: 'batch',
            entityId: batch.id,
          });
        }
      }

      return created;
    });

    return toIotReadingDto({ ...reading, batch: { id: batch.id } });
  }

  /** Admin: list all readings */
  async listAll(query: IotReadingsQuery): Promise<IotReadingsResponse> {
    const recordedAt = recordedAtFilter(query);
    const where = {
      ...(recordedAt ? { recordedAt } : {}),
      ...(query.sensorId ? { sensorId: query.sensorId } : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.iotReading.findMany({
        where,
        include: { batch: { select: { id: true } } },
        ...pageArgs(query.page, query.limit),
        orderBy: { recordedAt: query.sort },
      }),
      this.prisma.iotReading.count({ where }),
    ]);

    return {
      ...toPage(rows.map(toIotReadingDto), total, query.page, query.limit),
      dateRange: dateRangeFromQuery(query),
    };
  }

  /** Org user: list readings for batches related to this org */
  async listByOrg(
    orgId: string,
    query: IotReadingsQuery,
  ): Promise<IotReadingsResponse> {
    const related = await this.prisma.batch.findMany({
      where: visibleBatchWhere(orgId),
      select: { batchNo: true },
    });
    const batchNos = related.map((b) => b.batchNo);

    if (batchNos.length === 0) {
      return {
        items: [],
        pagination: {
          total: 0,
          page: query.page,
          limit: query.limit,
          hasNextPage: false,
          hasPreviousPage: false,
        },
        dateRange: dateRangeFromQuery(query),
      };
    }

    const recordedAt = recordedAtFilter(query);
    const where = {
      batchNo: { in: batchNos },
      ...(recordedAt ? { recordedAt } : {}),
      ...(query.sensorId ? { sensorId: query.sensorId } : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.iotReading.findMany({
        where,
        include: { batch: { select: { id: true } } },
        ...pageArgs(query.page, query.limit),
        orderBy: { recordedAt: query.sort },
      }),
      this.prisma.iotReading.count({ where }),
    ]);

    return {
      ...toPage(rows.map(toIotReadingDto), total, query.page, query.limit),
      dateRange: dateRangeFromQuery(query),
    };
  }

  /** Public: get readings by batch number */
  async getByBatchNo(
    batchNo: string,
    query: IotReadingsQuery,
  ): Promise<IotReadingsResponse> {
    const batch = await this.prisma.batch.findUnique({
      where: { batchNo },
      select: { batchNo: true },
    });

    if (!batch) {
      throw new NotFoundException('Batch not found');
    }

    const recordedAt = recordedAtFilter(query);
    const where = {
      batchNo,
      ...(recordedAt ? { recordedAt } : {}),
      ...(query.sensorId ? { sensorId: query.sensorId } : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.iotReading.findMany({
        where,
        include: { batch: { select: { id: true } } },
        ...pageArgs(query.page, query.limit),
        orderBy: { recordedAt: query.sort },
      }),
      this.prisma.iotReading.count({ where }),
    ]);

    return {
      ...toPage(rows.map(toIotReadingDto), total, query.page, query.limit),
      dateRange: dateRangeFromQuery(query),
    };
  }
}
