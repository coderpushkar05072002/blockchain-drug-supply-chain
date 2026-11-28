import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditEventName, LOW_STOCK_QUANTITY } from '@/common/constants/supply-chain';
import { toAlertDto } from '@/common/dto/alert.dto';
import { toAuditDto } from '@/common/dto/audit.dto';
import { toDrugDto } from '@/common/dto/drug.dto';
import { toLedgerDto } from '@/common/dto/ledger.dto';
import { toStorageDto } from '@/common/dto/storage.dto';
import { pageArgs, toPage } from '@/db/paginate';
import { PrismaService } from '@/db/prisma.service';
import { ComplianceService } from '@/modules/_api/compliance.service';
import { ConditionService } from '@/modules/org/condition.service';
import {
  assertApprovedOrg,
  assertCustodian,
} from '@/modules/org/supply-chain.policy';
import { visibleBatchWhere } from '@/modules/org/visibility';
import {
  AlertListQuery,
  AlertStatusInput,
  AuditListQuery,
  BreachInput,
  ConditionInput,
  RecordQuery,
  ScanQuery,
  StorageInput,
} from '@/common/validation/_index.zod';
import { PaginationQuery } from '@/common/validation/query.zod';
import { IOrgContext } from '@/types/org.type';
import { toConditionDto } from '@/common/dto/condition.dto';
import type { RecipientOrgDto } from '@/common/dto/organization.dto';
import { toBatchDto } from '@/common/dto/batch.dto';
import { toShipmentDto } from '@/common/dto/shipment.dto';
import { batchInclude, shipmentInclude } from '@/modules/org/visibility';

@Injectable()
export class OrgReadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly compliance: ComplianceService,
    private readonly conditions: ConditionService,
  ) {}

  async recordCondition(
    actorId: string,
    org: IOrgContext['org'],
    input: ConditionInput,
    forceUnsafe = false,
    note?: string,
  ) {
    assertApprovedOrg(org.status);
    const batch = await this.ownedBatch(org.id, input.batchId);
    return this.conditions.record(actorId, {
      batch,
      temperature: input.temperature,
      humidity: input.humidity,
      shipmentId: input.shipmentId,
      forceUnsafe,
      note,
    });
  }

  async listConditions(orgId: string, query: RecordQuery) {
    const where = {
      batch: visibleBatchWhere(orgId),
      ...(query.batchId ? { batchId: query.batchId } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.conditionReading.findMany({
        where,
        include: { result: true, recordedBy: true },
        ...pageArgs(query.page, query.limit),
        orderBy: { recordedAt: query.sort },
      }),
      this.prisma.conditionReading.count({ where }),
    ]);
    return toPage(
      rows.map((row) => toConditionDto(row)).filter((row) => row !== null),
      total,
      query.page,
      query.limit,
    );
  }

  async updateStorage(
    actorId: string,
    org: IOrgContext['org'],
    input: StorageInput,
  ) {
    assertApprovedOrg(org.status);
    await this.ownedBatch(org.id, input.batchId);
    const record = await this.prisma.$transaction(async (tx) => {
      const created = await tx.storageRecord.create({
        data: {
          batchId: input.batchId,
          orgId: org.id,
          location: input.location,
          conditionSummary: input.conditionSummary,
          updatedByUserId: actorId,
        },
        include: { org: true, updatedBy: true },
      });
      await this.compliance.record(tx, {
        orgId: org.id,
        event: AuditEventName.STORAGE_UPDATED,
        actorUserId: actorId,
        entityType: 'storage',
        entityId: created.id,
      });
      return created;
    });
    return toStorageDto(record);
  }

  async storage(orgId: string, query: RecordQuery) {
    const where = {
      batch: visibleBatchWhere(orgId),
      ...(query.batchId ? { batchId: query.batchId } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.storageRecord.findMany({
        where,
        include: { org: true, updatedBy: true },
        ...pageArgs(query.page, query.limit),
        orderBy: { createdAt: query.sort },
      }),
      this.prisma.storageRecord.count({ where }),
    ]);
    return toPage(
      rows.map((row) => toStorageDto(row)).filter((row) => row !== null),
      total,
      query.page,
      query.limit,
    );
  }

  async inventory(orgId: string) {
    const groups = await this.prisma.batch.groupBy({
      by: ['skuId'],
      where: { ownerOrgId: orgId },
      _sum: { quantity: true },
      _count: { id: true },
    });
    const skuIds = groups
      .map((group) => group.skuId)
      .filter((id): id is string => Boolean(id));
    const drugs = await this.prisma.drug.findMany({
      where: { id: { in: skuIds } },
    });
    const byId = new Map(drugs.map((drug) => [drug.id, drug]));

    return groups.map((group, index) => {
      const totalQuantity = group._sum.quantity ?? 0;
      return {
        index: index + 1,
        skuId: group.skuId,
        drug: toDrugDto(group.skuId ? byId.get(group.skuId) : null),
        totalQuantity,
        batchCount: group._count.id,
        lowStock: totalQuantity <= LOW_STOCK_QUANTITY,
      };
    });
  }

  async alerts(orgId: string, query: AlertListQuery) {
    const where = {
      recipientOrgId: orgId,
      ...(query.status ? { status: query.status } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.alert.findMany({
        where,
        include: { recipientOrg: true, recipientUser: true },
        ...pageArgs(query.page, query.limit),
        orderBy: { createdAt: query.sort },
      }),
      this.prisma.alert.count({ where }),
    ]);
    return toPage(
      rows.map((row) => toAlertDto(row)).filter((row) => row !== null),
      total,
      query.page,
      query.limit,
    );
  }

  async updateAlert(
    actorId: string,
    orgId: string,
    id: string,
    input: AlertStatusInput,
  ) {
    const existing = await this.prisma.alert.findFirst({
      where: { id, recipientOrgId: orgId },
    });
    if (!existing) throw new NotFoundException('Alert not found');

    const alert = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.alert.update({
        where: { id },
        data: { status: input.status },
        include: { recipientOrg: true, recipientUser: true },
      });
      await this.compliance.record(tx, {
        orgId,
        event: AuditEventName.ALERT_UPDATED,
        actorUserId: actorId,
        entityType: 'alert',
        entityId: id,
        metadata: { status: input.status },
      });
      return updated;
    });
    return toAlertDto(alert);
  }

  async audit(orgId: string, query: AuditListQuery) {
    const where = {
      orgId,
      ...(query.event ? { event: query.event } : {}),
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.entityId ? { entityId: query.entityId } : {}),
      ...(query.startDate || query.endDate
        ? {
            occurredAt: {
              ...(query.startDate ? { gte: query.startDate } : {}),
              ...(query.endDate ? { lte: query.endDate } : {}),
            },
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.auditEvent.findMany({
        where,
        include: { org: true, actor: true },
        ...pageArgs(query.page, query.limit),
        orderBy: { occurredAt: query.sort },
      }),
      this.prisma.auditEvent.count({ where }),
    ]);
    return toPage(
      rows.map((row) => toAuditDto(row)).filter((row) => row !== null),
      total,
      query.page,
      query.limit,
    );
  }

  async scan(orgId: string, query: ScanQuery) {
    const identifier = query.identifier;
    const qr = await this.prisma.qrRecord.findUnique({
      where: { qrIdentifier: identifier },
    });

    if (qr?.entityType === 'batch' || !qr) {
      const batch = await this.prisma.batch.findFirst({
        where: {
          AND: [
            visibleBatchWhere(orgId),
            qr ? { id: qr.entityId } : { batchNo: identifier },
          ],
        },
        include: batchInclude,
      });
      if (batch) return { entityType: 'batch' as const, batch: toBatchDto(batch), shipment: null };
    }

    if (qr?.entityType === 'shipment') {
      const shipment = await this.prisma.shipment.findFirst({
        where: { id: qr.entityId, OR: [{ fromOrgId: orgId }, { toOrgId: orgId }] },
        include: shipmentInclude,
      });
      if (shipment) {
        return {
          entityType: 'shipment' as const,
          batch: toBatchDto(shipment.batch),
          shipment: toShipmentDto(shipment),
        };
      }
    }

    throw new NotFoundException('No matching batch or shipment was found');
  }

  async dashboard(orgId: string) {
    const [custody, inbound, outbound, openAlerts] = await this.prisma.$transaction([
      this.prisma.batch.count({ where: { ownerOrgId: orgId } }),
      this.prisma.shipment.count({
        where: { toOrgId: orgId, status: 'in_transit' },
      }),
      this.prisma.shipment.count({
        where: { fromOrgId: orgId, status: 'in_transit' },
      }),
      this.prisma.alert.count({
        where: { recipientOrgId: orgId, status: 'open' },
      }),
    ]);

    return { custody, inbound, outbound, openAlerts };
  }

  async recipients(currentOrgId: string): Promise<RecipientOrgDto[]> {
    const orgs = await this.prisma.organization.findMany({
      where: {
        status: 'approved',
        type: { not: 'manufacturer' },
        id: { not: currentOrgId },
      },
      select: { id: true, name: true, type: true, licenseNo: true },
      orderBy: { name: 'asc' },
    });
    return orgs;
  }

  async ledger(orgId: string, query: PaginationQuery) {
    const where = { orgId };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.blockchainTransaction.findMany({
        where,
        ...pageArgs(query.page, query.limit),
        orderBy: { createdAt: query.sort },
      }),
      this.prisma.blockchainTransaction.count({ where }),
    ]);
    return toPage(
      rows.map((row) => toLedgerDto(row)).filter((row) => row !== null),
      total,
      query.page,
      query.limit,
    );
  }

  private async ownedBatch(orgId: string, batchId: string) {
    const batch = await this.prisma.batch.findUnique({
      where: { id: batchId },
      include: { drug: true },
    });
    if (!batch) throw new NotFoundException('Batch not found');
    try {
      assertCustodian(batch.ownerOrgId, orgId);
    } catch (error) {
      if (error instanceof ForbiddenException) throw error;
      throw error;
    }
    return batch;
  }
}

export type BreachBody = BreachInput;
