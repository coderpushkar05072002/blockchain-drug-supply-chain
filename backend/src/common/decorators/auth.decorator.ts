import { SetMetadata } from '@nestjs/common';
import { OrgType } from '@/db/generated/client/client';
import { MembershipRoleEnum, UserRoleEnum } from '@/types/auth.type';

export const ROLES_KEY = 'Roles';
export const IS_PUBLIC_KEY = 'Is_Public';
export const ORG_SCOPED_KEY = 'org_scoped';
export const ORG_TYPES_KEY = 'org_types';
export const ORG_ROLES_KEY = 'org_roles';
export const REQUIRES_APPROVED_ORG_KEY = 'requires_approved_org';

/** Restrict a route to platform roles stored on the user record. */
export const Roles = (...roles: `${UserRoleEnum}`[]) =>
  SetMetadata(ROLES_KEY, roles);

/** Skip authentication. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Require the x-org-id header and an active membership. */
export const OrgScoped = () => SetMetadata(ORG_SCOPED_KEY, true);

/** Restrict an organization route by organization type. */
export const OrgTypes = (...types: OrgType[]) =>
  SetMetadata(ORG_TYPES_KEY, types);

/** Restrict an organization route by membership role. */
export const OrgRoles = (...roles: `${MembershipRoleEnum}`[]) =>
  SetMetadata(ORG_ROLES_KEY, roles);

/** Block the route unless the active organization is approved. */
export const RequiresApprovedOrg = () =>
  SetMetadata(REQUIRES_APPROVED_ORG_KEY, true);
