import { Injectable, NotFoundException } from '@nestjs/common';
import { PUBLIC_VERIFICATION_DISCLAIMER } from '@/common/constants/supply-chain';
import { PrismaService } from '@/db/prisma.service';

@Injectable()
export class PublicService {
  constructor(private readonly prisma: PrismaService) {}

  async verify(identifier: string) {
    const qr = await this.prisma.qrRecord.findUnique({
      where: { qrIdentifier: identifier },
    });

    const batch = await this.prisma.batch.findFirst({
      where:
        qr?.entityType === 'batch'
          ? { id: qr.entityId }
          : { batchNo: identifier },
      include: {
        drug: true,
        manufacturerOrg: true,
        conditionReadings: {
          include: { result: true },
          orderBy: { recordedAt: 'desc' },
          take: 1,
        },
        custodyTransfers: {
          include: { toOrg: true },
          orderBy: { transferredAt: 'asc' },
        },
      },
    });

    if (!batch) throw new NotFoundException('Batch not found');

    const latest = batch.conditionReadings[0]?.result?.result ?? null;
    const unsafe = batch.conditionReadings.some(
      (reading: any) => reading.result?.result === 'unsafe',
    );

    return {
      productName: batch.drug?.name ?? null,
      batchNo: batch.batchNo,
      manufacturer: batch.manufacturerOrg
        ? { name: batch.manufacturerOrg.name, type: batch.manufacturerOrg.type }
        : null,
      status: batch.status,
      manufactureDate: batch.manufactureDate,
      expiryDate: batch.expiryDate,
      conditionStatus: unsafe ? 'unsafe' : latest,
      lastUpdated: batch.updatedAt,
      journey: [
        {
          type: batch.manufacturerOrg?.type ?? null,
          at: batch.createdAt,
        },
        ...batch.custodyTransfers
          .filter((transfer: any) => transfer.fromOrgId)
          .map((transfer: any) => ({
            type: transfer.toOrg?.type ?? null,
            at: transfer.transferredAt,
          })),
      ],
      disclaimer: PUBLIC_VERIFICATION_DISCLAIMER,
    };
  }
}
