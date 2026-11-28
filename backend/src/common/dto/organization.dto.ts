import { Organization } from '@/db/generated/client/client';

export interface OrganizationDto {
  id: string;
  index?: number;
  name: string;
  type: Organization['type'];
  status: Organization['status'];
  licenseNo: string;
  walletAddress: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface RecipientOrgDto {
  id: string;
  name: string;
  type: Organization['type'];
  licenseNo: string;
}

export function toOrganizationDto(
  org: Organization | null | undefined,
): OrganizationDto | null {
  if (!org) return null;

  return {
    id: org.id,
    name: org.name,
    type: org.type,
    status: org.status,
    licenseNo: org.licenseNo,
    walletAddress: org.walletAddress,
    createdAt: org.createdAt,
    updatedAt: org.updatedAt,
  };
}
