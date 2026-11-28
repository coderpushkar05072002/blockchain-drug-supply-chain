import { Batch, Drug, Organization } from '@/db/generated/client/client';
import { DrugDto, toDrugDto } from '@/common/dto/drug.dto';
import {
  OrganizationDto,
  toOrganizationDto,
} from '@/common/dto/organization.dto';

export interface BatchDto {
  id: string;
  index?: number;
  batchNo: string;
  skuId: string | null;
  manufacturerOrgId: string;
  ownerOrgId: string | null;
  manufactureDate: Date;
  expiryDate: Date;
  quantity: number;
  status: Batch['status'];
  createTxHash: string | null;
  txHash: string | null;
  createdAt: Date;
  updatedAt: Date;
  drug: DrugDto | null;
  manufacturer: OrganizationDto | null;
  owner: OrganizationDto | null;
}

type BatchRefs = Batch & {
  drug?: Drug | null;
  manufacturerOrg?: Organization | null;
  ownerOrg?: Organization | null;
};

export function toBatchDto(
  batch: BatchRefs | null | undefined,
): BatchDto | null {
  if (!batch) return null;

  return {
    id: batch.id,
    batchNo: batch.batchNo,
    skuId: batch.skuId,
    manufacturerOrgId: batch.manufacturerOrgId,
    ownerOrgId: batch.ownerOrgId,
    manufactureDate: batch.manufactureDate,
    expiryDate: batch.expiryDate,
    quantity: batch.quantity,
    status: batch.status,
    createTxHash: batch.createTxHash,
    txHash: batch.txHash,
    createdAt: batch.createdAt,
    updatedAt: batch.updatedAt,
    drug: toDrugDto(batch.drug),
    manufacturer: toOrganizationDto(batch.manufacturerOrg),
    owner: toOrganizationDto(batch.ownerOrg),
  };
}
