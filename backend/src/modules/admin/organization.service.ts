import { Injectable, NotFoundException } from '@nestjs/common';
import { AuditEventName } from '@/common/constants/supply-chain';
import { toOrganizationDto } from '@/common/dto/organization.dto';
import { pageArgs, toPage } from '@/db/paginate';
import { PrismaService } from '@/db/prisma.service';
import {
  AssignOrgAdminInput,
  CreateOrganizationInput,
  OrganizationListQuery,
  UpdateOrganizationStatusInput,
} from '@/common/validation/_index.zod';
import { InvitationService } from '@/modules/invitation/invitation.service';
import { ComplianceService } from '@/modules/_api/compliance.service';

@Injectable()
export class OrganizationAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly compliance: ComplianceService,
    private readonly invitations: InvitationService,
  ) {}

  async create(actorId: string, input: CreateOrganizationInput) {
    const org = await this.prisma.$transaction(async (tx) => {
      const created = await tx.organization.create({
        data: {
          name: input.name,
          type: input.type,
          licenseNo: input.licenseNo,
          walletAddress: input.walletAddress,
        },
      });

      await this.compliance.record(tx, {
        orgId: created.id,
        event: AuditEventName.ORG_CREATED,
        actorUserId: actorId,
        entityType: 'organization',
        entityId: created.id,
      });

      return created;
    });

    return toOrganizationDto(org);
  }

  async updateStatus(
    actorId: string,
    orgId: string,
    input: UpdateOrganizationStatusInput,
  ) {
    const org = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.organization.update({
        where: { id: orgId },
        data: { status: input.status },
      });

      await this.compliance.record(tx, {
        orgId,
        event: AuditEventName.ORG_STATUS_CHANGED,
        actorUserId: actorId,
        entityType: 'organization',
        entityId: orgId,
        metadata: { status: input.status },
      });

      return updated;
    });

    return toOrganizationDto(org);
  }

  async list(query: OrganizationListQuery) {
    const where = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.type ? { type: query.type } : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: 'insensitive' as const } },
              {
                licenseNo: {
                  contains: query.q,
                  mode: 'insensitive' as const,
                },
              },
            ],
          }
        : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.organization.findMany({
        where,
        ...pageArgs(query.page, query.limit),
        orderBy: { [query.sortOn]: query.sort },
      }),
      this.prisma.organization.count({ where }),
    ]);

    return toPage(
      rows.map((row) => toOrganizationDto(row)).filter((row) => row !== null),
      total,
      query.page,
      query.limit,
    );
  }

  async get(id: string) {
    const org = await this.prisma.organization.findUnique({ where: { id } });
    if (!org) throw new NotFoundException('Organization not found');
    return toOrganizationDto(org);
  }

  async assignAdmin(actorId: string, orgId: string, input: AssignOrgAdminInput) {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
    });
    if (!org) throw new NotFoundException('Organization not found');

    return this.invitations.create({
      orgId,
      email: input.email,
      role: 'org_admin',
      invitedById: actorId,
    });
  }
}
