import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { toMembershipDto } from '@/common/dto/membership.dto';
import { toUserDto } from '@/common/dto/user.dto';
import { PrismaService } from '@/db/prisma.service';
import { AcceptInvitationInput } from '@/common/validation/_index.zod';
import { InvitationService } from '@/modules/invitation/invitation.service';
import { BaseService } from '@/modules/_api/base.service';
import { IUserToken, UserRoleEnum } from '@/types/auth.type';
import { EncryptionUtil } from '@/utils/encryption.util';

@Injectable()
export class AuthService extends BaseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: EncryptionUtil,
    private readonly invitations: InvitationService,
  ) {
    super();
  }

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const matches = await this.tokens.comparePassword(
      password,
      user.password,
    );
    if (!matches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!user.isActive) {
      throw new ForbiddenException('Account is not active');
    }

    return this.issueSession(user.id, user.role as UserRoleEnum, user);
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { memberships: { include: { org: true } } },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Access Denied: Account not found');
    }

    return {
      user: toUserDto(user),
      memberships: user.memberships.map((membership) =>
        toMembershipDto(membership),
      ),
    };
  }

  acceptInvitation(input: AcceptInvitationInput, actorUserId?: string) {
    return this.invitations.accept(input, actorUserId);
  }

  listMyInvitations(userId: string) {
    return this.invitations.listPendingForUser(userId);
  }

  acceptInvitationById(invitationId: string, actorUserId: string) {
    return this.invitations.acceptById(invitationId, actorUserId);
  }

  previewInvitation(token: string) {
    return this.invitations.preview(token);
  }

  private async issueSession(
    userId: string,
    role: UserRoleEnum,
    user: Parameters<typeof toUserDto>[0],
  ) {
    const payload: IUserToken = { id: userId, role };
    const accessToken = await this.tokens.signJwtToken(payload);

    return {
      accessToken,
      expiresIn: this.tokens.tokenExpiresInSeconds(),
      user: toUserDto(user),
    };
  }
}
