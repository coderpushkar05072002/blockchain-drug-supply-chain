import { ConflictException, Injectable } from '@nestjs/common';
import { Batch, Drug, Prisma } from '@/db/generated/client/client';
import { AuditEventName } from '@/common/constants/supply-chain';
import { toConditionDto } from '@/common/dto/condition.dto';
import { PrismaService } from '@/db/prisma.service';
import { DbClient, ComplianceService } from '@/modules/_api/compliance.service';
import { evaluateThresholds } from '@/modules/org/condition.util';

type BatchWithDrug = Batch & { drug: Drug | null };

@Injectable()
export class ConditionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly compliance: ComplianceService,
  ) {}

  async record(
    actorId: string,
    input: {
      batch: BatchWithDrug;
      temperature: number;
      humidity: number;
      shipmentId?: string | null;
      forceUnsafe?: boolean;
      note?: string;
    },
  ) {
    return this.prisma.$transaction((tx) =>
      this.recordReading(tx, actorId, input),
    );
  }

  async recordReading(
    db: DbClient,
    actorId: string,
    input: {
      batch: BatchWithDrug;
      temperature: number;
      humidity: number;
      shipmentId?: string | null;
      forceUnsafe?: boolean;
      note?: string;
    },
  ) {
    if (!input.batch.drug) {
      throw new ConflictException('Product record is no longer available');
    }

    const evaluated = evaluateThresholds(
      input.batch.drug,
      input.temperature,
      input.humidity,
    );
    const result = input.forceUnsafe ? 'unsafe' : evaluated.result;
    const breachRef = input.forceUnsafe
      ? input.note || evaluated.breachRef || 'explicit'
      : evaluated.breachRef;

    const reading = await db.conditionReading.create({
      data: {
        batchId: input.batch.id,
        shipmentId: input.shipmentId ?? null,
        temperature: input.temperature,
        humidity: input.humidity,
        recordedByUserId: actorId,
        result: {
          create: {
            result,
            thresholdRef: evaluated.thresholdRef,
            breachRef,
          },
        },
      },
      include: { result: true, recordedBy: true },
    });

    await this.compliance.record(db, {
      orgId: input.batch.ownerOrgId,
      event: input.forceUnsafe
        ? AuditEventName.CONDITION_BREACH
        : AuditEventName.CONDITION_RECORDED,
      actorUserId: actorId,
      entityType: 'condition_reading',
      entityId: reading.id,
      metadata: { result },
    });

    if (result === 'unsafe') {
      await this.compliance.openAlert(db, {
        recipientOrgId: input.batch.ownerOrgId,
        type: 'condition_breach',
        severity: 'high',
        entityType: 'batch',
        entityId: input.batch.id,
      });
    }

    return toConditionDto(reading);
  }
}

export type ConditionDb = Prisma.TransactionClient;
