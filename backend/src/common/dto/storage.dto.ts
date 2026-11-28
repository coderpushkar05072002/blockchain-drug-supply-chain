import { Organization, StorageRecord, User } from '@/db/generated/client/client';
import {
  OrganizationDto,
  toOrganizationDto,
} from '@/common/dto/organization.dto';
import { UserDto, toUserDto } from '@/common/dto/user.dto';

export interface StorageDto {
  id: string;
  index?: number;
  batchId: string;
  orgId: string | null;
  location: string;
  conditionSummary: string;
  updatedAt: Date;
  createdAt: Date;
  txHash: string | null;
  org: OrganizationDto | null;
  updatedBy: UserDto | null;
}

type StorageRefs = StorageRecord & {
  org?: Organization | null;
  updatedBy?: User | null;
};

export function toStorageDto(
  record: StorageRefs | null | undefined,
): StorageDto | null {
  if (!record) return null;

  return {
    id: record.id,
    batchId: record.batchId,
    orgId: record.orgId,
    location: record.location,
    conditionSummary: record.conditionSummary,
    updatedAt: record.updatedAt,
    createdAt: record.createdAt,
    txHash: record.txHash,
    org: toOrganizationDto(record.org),
    updatedBy: toUserDto(record.updatedBy),
  };
}
