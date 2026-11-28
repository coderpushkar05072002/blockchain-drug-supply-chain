export enum UserRoleEnum {
  SUPER_ADMIN = 'super_admin',
  ORG_ADMIN = 'org_admin',
  ORG_STAFF = 'org_staff',
}

export enum MembershipRoleEnum {
  ORG_ADMIN = 'org_admin',
  ORG_STAFF = 'org_staff',
}

/** Access token identity. Status and membership are loaded from the database per request. */
export interface IUserToken {
  id: string;
  role: UserRoleEnum;
}
