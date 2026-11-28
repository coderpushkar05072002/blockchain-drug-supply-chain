import { DrugDto } from '@/common/dto/drug.dto';
import { OrganizationDto } from '@/common/dto/organization.dto';

export interface InventoryDto {
  index?: number;
  skuId: string | null;
  ownerOrgId?: string | null;
  ownerOrg?: OrganizationDto | null;
  drug: DrugDto | null;
  totalQuantity: number;
  batchCount: number;
  lowStock: boolean;
}
