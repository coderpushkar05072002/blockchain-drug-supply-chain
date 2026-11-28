import { MembershipRole, OrgStatus, OrgType } from '@/db/generated/client/client';

export interface IOrgContext {
  org: {
    id: string;
    name: string;
    type: OrgType;
    status: OrgStatus;
    licenseNo: string;
    walletAddress: string | null;
  };
  membership: {
    id: string;
    role: MembershipRole;
    isActive: boolean;
  };
}

export const ORG_ID_HEADER = 'x-org-id';
