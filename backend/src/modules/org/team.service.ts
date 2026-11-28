import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditEventName } from '@/common/constants/supply-chain';
import {
  toInvitationDto,
  toMembershipDto,
} from '@/common/dto/membership.dto';
import { pageArgs, toPage } from '@/db/paginate';
import { PrismaService } from '@/db/prisma.service';
import { InvitationService } from '@/modules/invitation/invitation.service';
import { ComplianceService } from '@/modules/_api/compliance.service';
import {
  InviteInput,
  MembershipUpdateInput,
} from '@/common/validation/_index.zod';
import { PaginationQuery } from '@/common/validation/query.zod';
import { IOrgContext } from '@/types/org.type';

@Injectable()
export class TeamService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly invitations: InvitationService,
    private readonly compliance: ComplianceService,
  ) {}

  async members(orgId: string, query: PaginationQuery) {
    const where = {
      orgId,
      ...(query.q
        ? {
            user: {
              OR: [
                { name: { contains: query.q, mode: 'insensitive' as const } },
                { email: { contains: query.q, mode: 'insensitive' as const } },
              ],
            },
          }
        : {}),
    };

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

  async listInvitations(orgId: string, query: PaginationQuery) {
    const where = { orgId, status: 'pending' as const };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.invitation.findMany({
        where,
        ...pageArgs(query.page, query.limit),
        orderBy: { createdAt: query.sort },
      }),
      this.prisma.invitation.count({ where }),
    ]);

    return toPage(
      rows.map((row) => toInvitationDto(row)).filter((row) => row !== null),
      total,
      query.page,
      query.limit,
    );
  }

  invite(actorId: string, org: IOrgContext['org'], input: InviteInput) {
    this.assertCanManage(org.status);
    return this.invitations.create({
      orgId: org.id,
      email: input.email,
      role: input.role,
      invitedById: actorId,
    });
  }

  revoke(actorId: string, org: IOrgContext['org'], invitationId: string) {
    this.assertCanManage(org.status);
    return this.invitations.revoke(org.id, invitationId, actorId);
  }

  async updateMember(
    actorId: string,
    org: IOrgContext['org'],
    membershipId: string,
    input: MembershipUpdateInput,
  ) {
    this.assertCanManage(org.status);

    const membership = await this.prisma.membership.findFirst({
      where: { id: membershipId, orgId: org.id },
    });
    if (!membership) throw new NotFoundException('Membership not found');
    if (membership.userId === actorId) {
      throw new ForbiddenException('You cannot change your own membership');
    }

    const demoting =
      (input.role === 'org_staff' && membership.role === 'org_admin') ||
      (input.isActive === false && membership.role === 'org_admin');

    if (demoting) {
      const admins = await this.prisma.membership.count({
        where: { orgId: org.id, role: 'org_admin', isActive: true },
      });
      if (admins <= 1) {
        throw new ConflictException(
          'The organization must keep one active admin',
        );
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.membership.update({
        where: { id: membership.id },
        data: {
          ...(input.role ? { role: input.role } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
        include: { user: true, org: true },
      });
      await this.compliance.record(tx, {
        orgId: org.id,
        event: AuditEventName.MEMBERSHIP_UPDATED,
        actorUserId: actorId,
        entityType: 'membership',
        entityId: row.id,
        metadata: input,
      });
      return row;
    });

    return toMembershipDto(updated);
  }

  private assertCanManage(status: IOrgContext['org']['status']) {
    if (status === 'suspended') {
      throw new ForbiddenException(
        'Suspended organizations cannot manage members',
      );
    }
  }
}
