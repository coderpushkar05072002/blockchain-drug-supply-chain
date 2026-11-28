import { Injectable, NotFoundException } from '@nestjs/common';
import { AuditEventName } from '@/common/constants/supply-chain';
import { toDrugDto } from '@/common/dto/drug.dto';
import { pageArgs, toPage } from '@/db/paginate';
import { PrismaService } from '@/db/prisma.service';
import { ComplianceService } from '@/modules/_api/compliance.service';
import { DrugInput, DrugUpdateInput } from '@/common/validation/_index.zod';
import { PaginationQuery } from '@/common/validation/query.zod';

@Injectable()
export class DrugService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly compliance: ComplianceService,
  ) {}

  async create(actorId: string, orgId: string, input: DrugInput) {
    const drug = await this.prisma.$transaction(async (tx) => {
      const created = await tx.drug.create({
        data: { ...input, ownerOrgId: orgId },
      });
      await this.compliance.record(tx, {
        orgId,
        event: AuditEventName.DRUG_CREATED,
        actorUserId: actorId,
        entityType: 'drug',
        entityId: created.id,
      });
      return created;
    });

    return toDrugDto(drug);
  }

  async update(
    actorId: string,
    orgId: string,
    id: string,
    input: DrugUpdateInput,
  ) {
    await this.getOwned(orgId, id);
    const drug = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.drug.update({ where: { id }, data: input });
      await this.compliance.record(tx, {
        orgId,
        event: AuditEventName.DRUG_UPDATED,
        actorUserId: actorId,
        entityType: 'drug',
        entityId: id,
      });
      return updated;
    });
    return toDrugDto(drug);
  }

  async remove(actorId: string, orgId: string, id: string) {
    await this.getOwned(orgId, id);
    await this.prisma.$transaction(async (tx) => {
      await this.compliance.record(tx, {
        orgId,
        event: AuditEventName.DRUG_DELETED,
        actorUserId: actorId,
        entityType: 'drug',
        entityId: id,
      });
      await tx.drug.delete({ where: { id } });
    });
  }

  async list(orgId: string, query: PaginationQuery) {
    const where = {
      ownerOrgId: orgId,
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

  async get(orgId: string, id: string) {
    return toDrugDto(await this.getOwned(orgId, id));
  }

  private async getOwned(orgId: string, id: string) {
    const drug = await this.prisma.drug.findFirst({
      where: { id, ownerOrgId: orgId },
    });
    if (!drug) throw new NotFoundException('Drug not found');
    return drug;
  }
}
