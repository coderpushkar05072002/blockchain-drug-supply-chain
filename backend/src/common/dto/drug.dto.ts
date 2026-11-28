import { Drug, Organization } from '@/db/generated/client/client';
import { toNumber } from '@/common/dto/decimal';
import {
  OrganizationDto,
  toOrganizationDto,
} from '@/common/dto/organization.dto';

export interface DrugDto {
  id: string;
  index?: number;
  skuCode: string;
  name: string;
  ownerOrgId: string;
  tempMin: number | null;
  tempMax: number | null;
  humidityMin: number | null;
  humidityMax: number | null;
  createdAt: Date;
  updatedAt: Date;
  ownerOrg?: OrganizationDto | null;
}

type DrugRefs = Drug & {
  ownerOrg?: Organization | null;
};

export function toDrugDto(drug: DrugRefs | null | undefined): DrugDto | null {
  if (!drug) return null;

  return {
    id: drug.id,
    skuCode: drug.skuCode,
    name: drug.name,
    ownerOrgId: drug.ownerOrgId,
    tempMin: toNumber(drug.tempMin),
    tempMax: toNumber(drug.tempMax),
    humidityMin: toNumber(drug.humidityMin),
    humidityMax: toNumber(drug.humidityMax),
    createdAt: drug.createdAt,
    updatedAt: drug.updatedAt,
    ownerOrg: toOrganizationDto(drug.ownerOrg),
  };
}
