import { Invitation, Membership, Organization, User } from '@/db/generated/client/client';
import {
  OrganizationDto,
  toOrganizationDto,
} from '@/common/dto/organization.dto';
import { UserDto, toUserDto } from '@/common/dto/user.dto';

export interface MembershipDto {
  id: string;
  index?: number;
  role: Membership['role'];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  user: UserDto | null;
  org: OrganizationDto | null;
}

type MembershipRefs = Membership & {
  user?: User | null;
  org?: Organization | null;
};

export function toMembershipDto(
  membership: MembershipRefs | null | undefined,
): MembershipDto | null {
  if (!membership) return null;

  return {
    id: membership.id,
    role: membership.role,
    isActive: membership.isActive,
    createdAt: membership.createdAt,
    updatedAt: membership.updatedAt,
    user: toUserDto(membership.user),
    org: toOrganizationDto(membership.org),
  };
}

export interface InvitationDto {
  id: string;
  index?: number;
  orgId: string;
  email: string;
  role: Invitation['role'];
  expiresAt: Date;
  status: Invitation['status'];
  createdAt: Date;
  token?: string;
  org?: OrganizationDto | null;
}

type InvitationRefs = Invitation & {
  org?: Organization | null;
};

export function toInvitationDto(
  invitation: InvitationRefs | null | undefined,
  token?: string,
): InvitationDto | null {
  if (!invitation) return null;

  return {
    id: invitation.id,
    orgId: invitation.orgId,
    email: invitation.email,
    role: invitation.role,
    expiresAt: invitation.expiresAt,
    status: invitation.status,
    createdAt: invitation.createdAt,
    ...(token ? { token } : {}),
    ...(invitation.org !== undefined
      ? { org: toOrganizationDto(invitation.org) }
      : {}),
  };
}
