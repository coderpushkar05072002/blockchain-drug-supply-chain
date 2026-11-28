import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { MembershipRole } from '@/db/generated/client/client';
import { AuditEventName } from '@/common/constants/supply-chain';
import { toInvitationDto } from '@/common/dto/membership.dto';
import { toOrganizationDto } from '@/common/dto/organization.dto';
import { toUserDto } from '@/common/dto/user.dto';
import { PrismaService } from '@/db/prisma.service';
import { AcceptInvitationInput } from '@/common/validation/_index.zod';
import { ComplianceService } from '@/modules/_api/compliance.service';
import { EncryptionUtil } from '@/utils/encryption.util';
import { hoursFromNow } from '@/utils/helper.utils';

const INVITE_HOURS = 24 * 7;

@Injectable()
export class InvitationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionUtil,
    private readonly compliance: ComplianceService,
  ) {}

  async create(input: {
    orgId: string;
    email: string;
    role: MembershipRole;
    invitedById: string;
  }) {
    const email = input.email.toLowerCase();
    const token = this.encryption.randomString(48);
    const tokenHash = this.encryption.createHash(token);

    const invitation = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({ where: { email } });

      if (existing) {
        const membership = await tx.membership.findUnique({
          where: { userId_orgId: { userId: existing.id, orgId: input.orgId } },
        });
        if (membership?.isActive) {
          throw new ConflictException(
            'This user is already an active member of the organization',
          );
        }
      } else {
        await tx.user.create({
          data: {
            email,
            name: email,
            password: await this.encryption.hashPassword(
              this.encryption.randomString(32),
            ),
            role: input.role,
            // Overrides the schema default. The account stays inactive until accept().
            isActive: false,
          },
        });
      }

      await tx.invitation.updateMany({
        where: { orgId: input.orgId, email, status: 'pending' },
        data: { status: 'revoked' },
      });

      const created = await tx.invitation.create({
        data: {
          orgId: input.orgId,
          email,
          role: input.role,
          tokenHash,
          expiresAt: hoursFromNow(INVITE_HOURS),
          invitedById: input.invitedById,
        },
      });

      await this.compliance.record(tx, {
        orgId: input.orgId,
        event: AuditEventName.USER_INVITED,
        actorUserId: input.invitedById,
        entityType: 'invitation',
        entityId: created.id,
        metadata: { email, role: input.role },
      });

      return created;
    });

    return toInvitationDto(invitation, token);
  }

  async listPendingForUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const now = new Date();
    const invitations = await this.prisma.invitation.findMany({
      where: {
        email: user.email.toLowerCase(),
        status: 'pending',
        expiresAt: { gt: now },
      },
      include: { org: true },
      orderBy: { createdAt: 'desc' },
    });

    return invitations.map((invitation) => toInvitationDto(invitation));
  }

  async preview(token: string) {
    const tokenHash = this.encryption.createHash(token);
    const invitation = await this.prisma.invitation.findUnique({
      where: { tokenHash },
      include: { org: true },
    });

    await this.assertAcceptable(invitation);

    const user = await this.prisma.user.findUnique({
      where: { email: invitation!.email },
      include: { _count: { select: { memberships: true } } },
    });

    const membershipCount = user?._count.memberships ?? 0;
    const accountBlocked = Boolean(
      user && !user.isActive && membershipCount > 0,
    );
    const needsPassword = Boolean(
      !accountBlocked && (!user || !user.isActive),
    );

    return {
      email: invitation!.email,
      role: invitation!.role,
      expiresAt: invitation!.expiresAt,
      status: invitation!.status,
      org: toOrganizationDto(invitation!.org),
      needsPassword,
      accountBlocked,
    };
  }

  async accept(input: AcceptInvitationInput, actorUserId?: string) {
    const tokenHash = this.encryption.createHash(input.token);

    const invitation = await this.prisma.invitation.findUnique({
      where: { tokenHash },
    });

    await this.assertAcceptable(invitation);

    if (actorUserId) {
      return this.acceptAsAuthenticatedUser(invitation!, actorUserId);
    }

    return this.acceptAsGuest(invitation!, input);
  }

  async acceptById(invitationId: string, actorUserId: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { id: invitationId },
    });

    await this.assertAcceptable(invitation);
    return this.acceptAsAuthenticatedUser(invitation!, actorUserId);
  }

  private async assertAcceptable(
    invitation: {
      id: string;
      status: string;
      expiresAt: Date;
    } | null,
  ) {
    if (!invitation || invitation.status === 'revoked') {
      throw new NotFoundException('Invitation is not valid');
    }

    if (invitation.status === 'accepted') {
      throw new ConflictException('Invitation has already been accepted');
    }

    if (
      invitation.status === 'expired' ||
      invitation.expiresAt.getTime() <= Date.now()
    ) {
      if (invitation.status === 'pending') {
        await this.prisma.invitation.update({
          where: { id: invitation.id },
          data: { status: 'expired' },
        });
      }
      throw new UnprocessableEntityException('Invitation has expired');
    }
  }

  private async acceptAsAuthenticatedUser(
    invitation: {
      id: string;
      orgId: string;
      email: string;
      role: MembershipRole;
    },
    actorUserId: string,
  ) {
    const actor = await this.prisma.user.findUnique({
      where: { id: actorUserId },
    });

    if (!actor || !actor.isActive) {
      throw new ForbiddenException('Account is not active');
    }

    if (actor.email.toLowerCase() !== invitation.email.toLowerCase()) {
      throw new ForbiddenException(
        `Please sign in with ${invitation.email} to accept this invitation`,
      );
    }

    return this.finalizeAccept(invitation, actor.id);
  }

  private async acceptAsGuest(
    invitation: {
      id: string;
      orgId: string;
      email: string;
      role: MembershipRole;
    },
    input: AcceptInvitationInput,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { email: invitation.email },
    });

    if (!user) {
      throw new ForbiddenException('Account is not available');
    }

    if (!user.isActive) {
      const membershipCount = await this.prisma.membership.count({
        where: { userId: user.id },
      });
      if (membershipCount > 0) {
        throw new ForbiddenException(
          'This account has been deactivated. Contact an administrator.',
        );
      }
      if (!input.name || !input.password) {
        throw new UnprocessableEntityException(
          'Name and password are required to accept this invitation',
        );
      }
    }

    const passwordHash =
      !user.isActive && input.password
        ? await this.encryption.hashPassword(input.password)
        : null;

    return this.finalizeAccept(invitation, user.id, {
      activate: !user.isActive
        ? { name: input.name!, passwordHash: passwordHash! }
        : undefined,
    });
  }

  private async finalizeAccept(
    invitation: {
      id: string;
      orgId: string;
      email: string;
      role: MembershipRole;
    },
    userId: string,
    options?: {
      activate?: { name: string; passwordHash: string };
    },
  ) {
    const result = await this.prisma.$transaction(async (tx) => {
      // Re-read inside the transaction so concurrent accepts stay consistent.
      const current = await tx.invitation.findUnique({
        where: { id: invitation.id },
      });
      if (!current || current.status !== 'pending') {
        throw new ConflictException('Invitation has already been accepted');
      }

      let activeUser = await tx.user.findUniqueOrThrow({
        where: { id: userId },
      });

      if (options?.activate) {
        activeUser = await tx.user.update({
          where: { id: userId },
          data: {
            name: options.activate.name,
            password: options.activate.passwordHash,
            isActive: true,
          },
        });
      }

      const membership = await tx.membership.upsert({
        where: {
          userId_orgId: { userId: activeUser.id, orgId: invitation.orgId },
        },
        update: { role: invitation.role, isActive: true },
        create: {
          userId: activeUser.id,
          orgId: invitation.orgId,
          role: invitation.role,
          isActive: true,
        },
        include: { org: true },
      });

      await tx.invitation.update({
        where: { id: invitation.id },
        data: { status: 'accepted' },
      });

      await this.compliance.record(tx, {
        orgId: invitation.orgId,
        event: AuditEventName.INVITE_ACCEPTED,
        actorUserId: activeUser.id,
        entityType: 'membership',
        entityId: membership.id,
      });

      return { user: activeUser, membership };
    });

    return {
      user: toUserDto(result.user),
      membershipId: result.membership.id,
      orgId: result.membership.orgId,
    };
  }

  async revoke(orgId: string, invitationId: string, actorUserId: string) {
    const invitation = await this.prisma.invitation.findFirst({
      where: { id: invitationId, orgId },
    });

    if (!invitation) throw new NotFoundException('Invitation not found');
    if (invitation.status !== 'pending') {
      throw new ConflictException('Only a pending invitation can be revoked');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.invitation.update({
        where: { id: invitation.id },
        data: { status: 'revoked' },
      });
      await this.compliance.record(tx, {
        orgId,
        event: AuditEventName.INVITE_REVOKED,
        actorUserId,
        entityType: 'invitation',
        entityId: invitation.id,
      });
      return row;
    });

    return toInvitationDto(updated);
  }
}
