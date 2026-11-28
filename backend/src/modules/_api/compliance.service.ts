import { Injectable } from '@nestjs/common';
import { Prisma, PrismaClient } from '@/db/generated/client/client';
import { LOW_STOCK_QUANTITY } from '@/common/constants/supply-chain';

export type DbClient = Prisma.TransactionClient | PrismaClient;

@Injectable()
export class ComplianceService {
  async record(
    db: Pick<DbClient, 'auditEvent'>,
    input: {
      orgId?: string | null;
      event: string;
      actorUserId?: string | null;
      entityType: string;
      entityId: string;
      txReference?: string | null;
      metadata?: Prisma.InputJsonValue;
    },
  ) {
    return db.auditEvent.create({
      data: {
        orgId: input.orgId ?? null,
        event: input.event,
        actorUserId: input.actorUserId ?? null,
        entityType: input.entityType,
        entityId: input.entityId,
        txReference: input.txReference ?? null,
        metadata: input.metadata,
      },
    });
  }

  async openAlert(
    db: Pick<DbClient, 'alert'>,
    input: {
      recipientOrgId?: string | null;
      recipientUserId?: string | null;
      type: 'low_stock' | 'mismatch' | 'condition_breach';
      severity: 'low' | 'medium' | 'high';
      entityType: string;
      entityId: string;
    },
  ) {
    return db.alert.create({
      data: {
        recipientOrgId: input.recipientOrgId ?? null,
        recipientUserId: input.recipientUserId ?? null,
        type: input.type,
        severity: input.severity,
        entityType: input.entityType,
        entityId: input.entityId,
      },
    });
  }

  async ensureLowStock(
    db: Pick<DbClient, 'alert'>,
    batch: { id: string; quantity: number; ownerOrgId: string | null },
  ) {
    if (batch.quantity > LOW_STOCK_QUANTITY) return;

    const existing = await db.alert.findFirst({
      where: {
        type: 'low_stock',
        entityType: 'batch',
        entityId: batch.id,
        status: { in: ['open', 'acknowledged'] },
      },
    });

    if (existing) return;

    await this.openAlert(db, {
      recipientOrgId: batch.ownerOrgId,
      type: 'low_stock',
      severity: batch.quantity === 0 ? 'high' : 'medium',
      entityType: 'batch',
      entityId: batch.id,
    });
  }
}
