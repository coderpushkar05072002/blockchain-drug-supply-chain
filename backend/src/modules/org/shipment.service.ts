import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditEventName } from '@/common/constants/supply-chain';
import { toShipmentDto } from '@/common/dto/shipment.dto';
import { pageArgs, toPage } from '@/db/paginate';
import { PrismaService } from '@/db/prisma.service';
import { ComplianceService } from '@/modules/_api/compliance.service';
import { ConditionService } from '@/modules/org/condition.service';
import {
  assertApprovedOrg,
  assertCanDispatch,
  assertCanReceive,
} from '@/modules/org/supply-chain.policy';
import { shipmentInclude, visibleShipmentWhere } from '@/modules/org/visibility';
import {
  MismatchInput,
  ReceiveInput,
  ShipmentListQuery,
} from '@/common/validation/_index.zod';
import { IOrgContext } from '@/types/org.type';

@Injectable()
export class ShipmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly compliance: ComplianceService,
    private readonly conditions: ConditionService,
  ) {}

  async list(orgId: string, query: ShipmentListQuery) {
    const where = {
      AND: [
        visibleShipmentWhere(orgId),
        ...(query.status ? [{ status: query.status }] : []),
        ...(query.batchId ? [{ batchId: query.batchId }] : []),
      ],
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.shipment.findMany({
        where,
        include: shipmentInclude,
        ...pageArgs(query.page, query.limit),
        orderBy: { [query.sortOn]: query.sort },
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

  async get(orgId: string, id: string) {
    const row = await this.prisma.shipment.findFirst({
      where: { id, AND: [visibleShipmentWhere(orgId)] },
      include: shipmentInclude,
    });
    if (!row) throw new NotFoundException('Shipment not found');
    return toShipmentDto(row);
  }

  async receive(
    actorId: string,
    org: IOrgContext['org'],
    shipmentId: string,
    input: ReceiveInput,
  ) {
    assertCanReceive(org.type);
    assertApprovedOrg(org.status);

    const shipment = await this.prisma.$transaction(async (tx) => {
      const current = await tx.shipment.findUnique({
        where: { id: shipmentId },
        include: { batch: { include: { drug: true } } },
      });
      if (!current) throw new NotFoundException('Shipment not found');
      if (current.status !== 'in_transit') {
        throw new ConflictException('Shipment is not in transit');
      }
      if (current.toOrgId !== org.id) {
        throw new ForbiddenException('Only the intended receiver can receive this shipment');
      }
      if (input.receivedQuantity !== current.quantity) {
        throw new ConflictException(
          'Received quantity does not match the shipment. Report a mismatch.',
        );
      }

      const updated = await tx.shipment.update({
        where: { id: current.id },
        data: { status: 'delivered', receivedAt: new Date() },
        include: shipmentInclude,
      });

      await tx.batch.update({
        where: { id: current.batchId },
        data: {
          ownerOrgId: org.id,
          status: org.type === 'retailer' ? 'completed' : 'approved',
        },
      });

      await tx.custodyTransfer.create({
        data: {
          batchId: current.batchId,
          shipmentId: current.id,
          fromOrgId: current.fromOrgId,
          toOrgId: org.id,
          quantity: current.quantity,
        },
      });

      if (input.temperature !== undefined && input.humidity !== undefined) {
        await this.conditions.recordReading(tx, actorId, {
          batch: { ...current.batch, ownerOrgId: org.id },
          temperature: input.temperature,
          humidity: input.humidity,
          shipmentId: current.id,
        });
      }

      await this.compliance.record(tx, {
        orgId: org.id,
        event: AuditEventName.SHIPMENT_RECEIVED,
        actorUserId: actorId,
        entityType: 'shipment',
        entityId: current.id,
      });

      return updated;
    });

    return toShipmentDto(shipment);
  }

  async mismatch(
    actorId: string,
    org: IOrgContext['org'],
    shipmentId: string,
    input: MismatchInput,
  ) {
    assertCanReceive(org.type);
    assertApprovedOrg(org.status);

    return this.prisma.$transaction(async (tx) => {
      const shipment = await tx.shipment.findUnique({
        where: { id: shipmentId },
      });
      if (!shipment) throw new NotFoundException('Shipment not found');
      if (shipment.status !== 'in_transit') {
        throw new ConflictException('Shipment is not in transit');
      }
      if (shipment.toOrgId !== org.id) {
        throw new ForbiddenException(
          'Only the intended receiver can report a mismatch',
        );
      }
      if (input.receivedQuantity === shipment.quantity) {
        throw new ConflictException('Received quantity matches the shipment');
      }

      const row = await tx.mismatch.create({
        data: {
          shipmentId: shipment.id,
          expectedQuantity: shipment.quantity,
          receivedQuantity: input.receivedQuantity,
          type: input.type,
          description: input.description,
          reportedByUserId: actorId,
          orgId: org.id,
        },
      });

      await this.compliance.openAlert(tx, {
        recipientOrgId: shipment.toOrgId,
        type: 'mismatch',
        severity: 'high',
        entityType: 'shipment',
        entityId: shipment.id,
      });
      await this.compliance.openAlert(tx, {
        recipientOrgId: shipment.fromOrgId,
        type: 'mismatch',
        severity: 'high',
        entityType: 'shipment',
        entityId: shipment.id,
      });
      await this.compliance.record(tx, {
        orgId: org.id,
        event: AuditEventName.MISMATCH_REPORTED,
        actorUserId: actorId,
        entityType: 'mismatch',
        entityId: row.id,
      });

      return {
        id: row.id,
        shipmentId: row.shipmentId,
        expectedQuantity: row.expectedQuantity,
        receivedQuantity: row.receivedQuantity,
        type: row.type,
        description: row.description,
        createdAt: row.createdAt,
      };
    });
  }

  async cancel(actorId: string, org: IOrgContext['org'], shipmentId: string) {
    assertCanDispatch(org.type);
    assertApprovedOrg(org.status);

    const shipment = await this.prisma.$transaction(async (tx) => {
      const current = await tx.shipment.findUnique({ where: { id: shipmentId } });
      if (!current) throw new NotFoundException('Shipment not found');
      if (current.status !== 'in_transit') {
        throw new ConflictException('Shipment is not in transit');
      }
      if (current.fromOrgId !== org.id) {
        throw new ForbiddenException('Only the sender can cancel this shipment');
      }

      const updated = await tx.shipment.update({
        where: { id: current.id },
        data: { status: 'cancelled' },
        include: shipmentInclude,
      });
      await this.compliance.record(tx, {
        orgId: org.id,
        event: AuditEventName.SHIPMENT_CANCELLED,
        actorUserId: actorId,
        entityType: 'shipment',
        entityId: current.id,
      });
      return updated;
    });

    return toShipmentDto(shipment);
  }
}
