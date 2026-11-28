import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@/db/generated/client/client';
import { toAlertDto } from '@/common/dto/alert.dto';
import { toAuditDto } from '@/common/dto/audit.dto';
import { toBatchDto } from '@/common/dto/batch.dto';
import { toConditionDto } from '@/common/dto/condition.dto';
import { toDrugDto } from '@/common/dto/drug.dto';
import { toIotReadingDto } from '@/common/dto/iot.dto';
import { toLedgerDto } from '@/common/dto/ledger.dto';
import { toMembershipDto } from '@/common/dto/membership.dto';
import { toOrganizationDto } from '@/common/dto/organization.dto';
import { toShipmentDto } from '@/common/dto/shipment.dto';
import { toStorageDto } from '@/common/dto/storage.dto';
import { toUserDto } from '@/common/dto/user.dto';
import { pageArgs, toPage } from '@/db/paginate';
import { PrismaService } from '@/db/prisma.service';
import {
  AdminOrgScopedListQuery,
  AdminRecordQuery,
  AlertListQuery,
  AlertUpdateInput,
  AuditListQuery,
  IotReadingsQuery,
  UpdateUserInput,
  UserListQuery,
} from '@/common/validation/_index.zod';
import { PaginationQuery } from '@/common/validation/query.zod';
import {
  AuditEventName,
  LOW_STOCK_QUANTITY,
} from '@/common/constants/supply-chain';
import { ComplianceService } from '@/modules/_api/compliance.service';
import { batchInclude as orgBatchInclude, shipmentInclude as orgShipmentInclude } from '@/modules/org/visibility';

const batchInclude = {
  drug: true,
  manufacturerOrg: true,
  ownerOrg: true,
} satisfies Prisma.BatchInclude;

const shipmentInclude = {
  fromOrg: true,
  toOrg: true,
  batch: { include: batchInclude },
} satisfies Prisma.ShipmentInclude;

@Injectable()
export class PlatformService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly compliance: ComplianceService,
  ) {}

  async dashboard() {
    const [
      organizations,
      pending,
      approved,
      suspended,
      users,
      activeUsers,
      batches,
      inTransit,
      openAlerts,
    ] = await this.prisma.$transaction([
      this.prisma.organization.count(),
      this.prisma.organization.count({ where: { status: 'pending' } }),
      this.prisma.organization.count({ where: { status: 'approved' } }),
      this.prisma.organization.count({ where: { status: 'suspended' } }),
      this.prisma.user.count(),
      this.prisma.user.count({ where: { isActive: true } }),
      this.prisma.batch.count(),
      this.prisma.shipment.count({ where: { status: 'in_transit' } }),
      this.prisma.alert.count({ where: { status: 'open' } }),
    ]);

    return {
      organizations: { total: organizations, pending, approved, suspended },
      users: { total: users, active: activeUsers },
      batches: { total: batches },
      shipments: { inTransit },
      alerts: { open: openAlerts },
    };
  }

  async users(query: UserListQuery) {
    const where = {
      role: query.role ? query.role : { not: 'super_admin' as const },
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: 'insensitive' as const } },
              { email: { contains: query.q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        ...pageArgs(query.page, query.limit),
        orderBy: { [query.sortOn]: query.sort },
      }),
      this.prisma.user.count({ where }),
    ]);

    return toPage(
      rows.map((row) => toUserDto(row)).filter((row) => row !== null),
      total,
      query.page,
      query.limit,
    );
  }

  async user(id: string) {
    const row = await this.prisma.user.findUnique({
      where: { id },
      include: {
        memberships: { include: { org: true, user: true } },
      },
    });
    if (!row) throw new NotFoundException('User not found');
    return {
      user: toUserDto(row),
      memberships: row.memberships
        .map((m) => toMembershipDto(m))
        .filter((m) => m !== null),
    };
  }

  async updateUser(id: string, input: UpdateUserInput) {
    const row = await this.prisma.user.update({
      where: { id },
      data: { isActive: input.isActive },
    });
    return toUserDto(row);
  }

  async audit(query: AuditListQuery) {
    const where = {
      ...(query.orgId ? { orgId: query.orgId } : {}),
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

  async drugs(query: AdminOrgScopedListQuery) {
    const where = {
      ...(query.orgId ? { ownerOrgId: query.orgId } : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: 'insensitive' as const } },
              { skuCode: { contains: query.q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.drug.findMany({
        where,
        include: { ownerOrg: true },
        ...pageArgs(query.page, query.limit),
        orderBy: { createdAt: query.sort },
      }),
      this.prisma.drug.count({ where }),
    ]);

    return toPage(
      rows.map((row) => toDrugDto(row)).filter((row) => row !== null),
      total,
      query.page,
      query.limit,
    );
  }

  async drug(id: string) {
    const row = await this.prisma.drug.findUnique({
      where: { id },
      include: { ownerOrg: true },
    });
    if (!row) throw new NotFoundException('Drug not found');
    return toDrugDto(row);
  }

  async batches(query: AdminOrgScopedListQuery) {
    const where = {
      ...(query.orgId
        ? {
            OR: [
              { ownerOrgId: query.orgId },
              { manufacturerOrgId: query.orgId },
            ],
          }
        : {}),
      ...(query.status ? { status: query.status as never } : {}),
      ...(query.q
        ? { batchNo: { contains: query.q, mode: 'insensitive' as const } }
        : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.batch.findMany({
        where,
        include: batchInclude,
        ...pageArgs(query.page, query.limit),
        orderBy: { createdAt: query.sort },
      }),
      this.prisma.batch.count({ where }),
    ]);

    return toPage(
      rows.map((row) => toBatchDto(row)).filter((row) => row !== null),
      total,
      query.page,
      query.limit,
    );
  }

  async batch(id: string) {
    const row = await this.prisma.batch.findUnique({
      where: { id },
      include: batchInclude,
    });
    if (!row) throw new NotFoundException('Batch not found');
    return toBatchDto(row);
  }

  async shipments(query: AdminOrgScopedListQuery) {
    const where = {
      ...(query.orgId
        ? {
            OR: [{ fromOrgId: query.orgId }, { toOrgId: query.orgId }],
          }
        : {}),
      ...(query.batchId ? { batchId: query.batchId } : {}),
      ...(query.status ? { status: query.status as never } : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.shipment.findMany({
        where,
        include: shipmentInclude,
        ...pageArgs(query.page, query.limit),
        orderBy: { createdAt: query.sort },
      }),
      this.prisma.shipment.count({ where }),
    ]);

    return toPage(
      rows.map((row) => toShipmentDto(row)).filter((row) => row !== null),
      total,
      query.page,
      query.limit,
    );
  }

  async shipment(id: string) {
    const row = await this.prisma.shipment.findUnique({
      where: { id },
      include: shipmentInclude,
    });
    if (!row) throw new NotFoundException('Shipment not found');
    return toShipmentDto(row);
  }

  async alerts(query: AlertListQuery) {
    const where = {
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

  async inventory(orgId?: string) {
    const groups = await this.prisma.batch.groupBy({
      by: ['skuId', 'ownerOrgId'],
      where: {
        ownerOrgId: orgId ? orgId : { not: null },
      },
      _sum: { quantity: true },
      _count: { id: true },
    });
    const skuIds = groups
      .map((g) => g.skuId)
      .filter((id): id is string => Boolean(id));
    const ownerOrgIds = groups
      .map((g) => g.ownerOrgId)
      .filter((id): id is string => Boolean(id));
    const [drugs, orgs] = await Promise.all([
      this.prisma.drug.findMany({
        where: { id: { in: skuIds } },
        include: { ownerOrg: true },
      }),
      this.prisma.organization.findMany({
        where: { id: { in: ownerOrgIds } },
      }),
    ]);
    const byId = new Map(drugs.map((d) => [d.id, d]));
    const orgById = new Map(orgs.map((o) => [o.id, o]));

    return groups.map((group, index) => {
      const totalQuantity = group._sum.quantity ?? 0;
      const owner =
        group.ownerOrgId != null ? orgById.get(group.ownerOrgId) : null;
      return {
        index: index + 1,
        skuId: group.skuId,
        ownerOrgId: group.ownerOrgId,
        ownerOrg: toOrganizationDto(owner),
        drug: toDrugDto(group.skuId ? byId.get(group.skuId) : null),
        totalQuantity,
        batchCount: group._count.id,
        lowStock: totalQuantity <= LOW_STOCK_QUANTITY,
      };
    });
  }

  async scan(identifier: string) {
    const qr = await this.prisma.qrRecord.findUnique({
      where: { qrIdentifier: identifier },
    });

    if (qr?.entityType === 'batch' || !qr) {
      const batch = await this.prisma.batch.findFirst({
        where: qr ? { id: qr.entityId } : { batchNo: identifier },
        include: orgBatchInclude,
      });
      if (batch) {
        return {
          entityType: 'batch' as const,
          batch: toBatchDto(batch),
          shipment: null,
        };
      }
    }

    if (qr?.entityType === 'shipment') {
      const shipment = await this.prisma.shipment.findFirst({
        where: { id: qr.entityId },
        include: orgShipmentInclude,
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

  async updateAlert(actorId: string, id: string, input: AlertUpdateInput) {
    const alert = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.alert.update({
        where: { id },
        data: { status: input.status },
        include: { recipientOrg: true, recipientUser: true },
      });
      await this.compliance.record(tx, {
        orgId: updated.recipientOrgId,
        event: AuditEventName.ALERT_UPDATED,
        actorUserId: actorId,
        entityType: 'alert',
        entityId: updated.id,
        metadata: { status: input.status },
      });
      return updated;
    });

    return toAlertDto(alert);
  }

  async ledger(query: PaginationQuery, orgId?: string) {
    const where = orgId ? { orgId } : {};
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

  async conditions(query: AdminRecordQuery) {
    const where = {
      ...(query.batchId ? { batchId: query.batchId } : {}),
      ...(query.orgId
        ? {
            batch: {
              OR: [
                { ownerOrgId: query.orgId },
                { manufacturerOrgId: query.orgId },
              ],
            },
          }
        : {}),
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

  async storage(query: AdminRecordQuery) {
    const where = {
      ...(query.batchId ? { batchId: query.batchId } : {}),
      ...(query.orgId ? { orgId: query.orgId } : {}),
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

  async iotReadings(query: IotReadingsQuery) {
    const recordedAt =
      query.startDate || query.endDate
        ? {
            ...(query.startDate ? { gte: query.startDate } : {}),
            ...(query.endDate ? { lte: query.endDate } : {}),
          }
        : undefined;

    let batchNos: string[] | undefined;
    if (query.orgId) {
      const batches = await this.prisma.batch.findMany({
        where: {
          OR: [{ ownerOrgId: query.orgId }, { manufacturerOrgId: query.orgId }],
        },
        select: { batchNo: true },
      });
      batchNos = batches.map((b) => b.batchNo);
    }

    const where = {
      ...(recordedAt ? { recordedAt } : {}),
      ...(query.sensorId ? { sensorId: query.sensorId } : {}),
      ...(batchNos ? { batchNo: { in: batchNos } } : {}),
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
      dateRange: {
        from: query.startDate ?? null,
        to: query.endDate ?? null,
      },
    };
  }

  async orgMembers(orgId: string, query: PaginationQuery) {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { id: true },
    });
    if (!org) throw new NotFoundException('Organization not found');

    const where = { orgId };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.membership.findMany({
        where,
        include: { user: true, org: true },
        ...pageArgs(query.page, query.limit),
        orderBy: { createdAt: query.sort },
      }),
      this.prisma.membership.count({ where }),
    ]);

    return toPage(
      rows.map((row) => toMembershipDto(row)).filter((row) => row !== null),
      total,
      query.page,
      query.limit,
    );
  }
}
