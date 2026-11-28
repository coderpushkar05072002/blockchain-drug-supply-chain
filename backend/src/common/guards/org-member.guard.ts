import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { z } from 'zod';
import {
  IS_PUBLIC_KEY,
  ORG_ROLES_KEY,
  ORG_SCOPED_KEY,
} from '@/common/decorators/auth.decorator';
import { prettifyError } from '@/common/validation/validate.zod';
import { PrismaService } from '@/db/prisma.service';
import { MembershipRoleEnum, IUserToken } from '@/types/auth.type';
import { IOrgContext, ORG_ID_HEADER } from '@/types/org.type';

const orgHeaderSchema = z.object({
  orgId: z.uuid('x-org-id must be a valid id'),
});

type GuardRequest = {
  headers?: Record<string, string | string[] | undefined>;
  user?: IUserToken;
  orgContext?: IOrgContext;
};

@Injectable()
export class OrgMemberGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const orgScoped = this.reflector.getAllAndOverride<boolean>(
      ORG_SCOPED_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!orgScoped) return true;

    const req = context.switchToHttp().getRequest<GuardRequest>();
    const rawHeader = req.headers?.[ORG_ID_HEADER];
    const orgId = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    const parsed = orgHeaderSchema.safeParse({ orgId });

    if (!parsed.success) {
      throw new UnprocessableEntityException(
        prettifyError(parsed.error, 'query')[0],
      );
    }

    if (!req.user) {
      throw new ForbiddenException('Access Denied: Not authenticated');
    }

    const org = await this.prisma.organization.findUnique({
      where: { id: parsed.data.orgId },
    });

    if (!org) throw new NotFoundException('Organization not found');

    const membership = await this.prisma.membership.findUnique({
      where: {
        userId_orgId: { userId: req.user.id, orgId: org.id },
      },
    });

    if (!membership || !membership.isActive) {
      throw new ForbiddenException(
        'You are not an active member of this organization',
      );
    }

    const allowedRoles = this.reflector.getAllAndOverride<
      `${MembershipRoleEnum}`[]
    >(ORG_ROLES_KEY, [context.getHandler(), context.getClass()]);

    if (allowedRoles?.length && !allowedRoles.includes(membership.role)) {
      throw new ForbiddenException('Organization admin access is required');
    }

    req.orgContext = {
      org: {
        id: org.id,
        name: org.name,
        type: org.type,
        status: org.status,
        licenseNo: org.licenseNo,
        walletAddress: org.walletAddress,
      },
      membership: {
        id: membership.id,
        role: membership.role,
        isActive: membership.isActive,
      },
    };

    return true;
  }
}
