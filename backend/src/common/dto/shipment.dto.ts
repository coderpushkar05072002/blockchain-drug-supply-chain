import { Organization, Shipment } from '@/db/generated/client/client';
import {
  OrganizationDto,
  toOrganizationDto,
} from '@/common/dto/organization.dto';
import { BatchDto, toBatchDto } from '@/common/dto/batch.dto';
import { Batch, Drug } from '@/db/generated/client/client';

type ShipmentRefs = Shipment & {
  fromOrg?: Organization | null;
  toOrg?: Organization | null;
  batch?: (Batch & {
    drug?: Drug | null;
    manufacturerOrg?: Organization | null;
    ownerOrg?: Organization | null;
  }) | null;
};

export interface ShipmentDto {
  id: string;
  index?: number;
  batchId: string;
  fromOrgId: string;
  toOrgId: string;
  quantity: number;
  status: Shipment['status'];
  vehicleDetails: string | null;
  driverDetails: string | null;
  dispatchedAt: Date;
  receivedAt: Date | null;
  dispatchTxHash: string | null;
  receiveTxHash: string | null;
  createdAt: Date;
  updatedAt: Date;
  fromOrg: OrganizationDto | null;
  toOrg: OrganizationDto | null;
  batch: BatchDto | null;
}

export function toShipmentDto(
  shipment: ShipmentRefs | null | undefined,
): ShipmentDto | null {
  if (!shipment) return null;

  return {
    id: shipment.id,
    batchId: shipment.batchId,
    fromOrgId: shipment.fromOrgId,
    toOrgId: shipment.toOrgId,
    quantity: shipment.quantity,
    status: shipment.status,
    vehicleDetails: shipment.vehicleDetails,
    driverDetails: shipment.driverDetails,
    dispatchedAt: shipment.dispatchedAt,
    receivedAt: shipment.receivedAt,
    dispatchTxHash: shipment.dispatchTxHash,
    receiveTxHash: shipment.receiveTxHash,
    createdAt: shipment.createdAt,
    updatedAt: shipment.updatedAt,
    fromOrg: toOrganizationDto(shipment.fromOrg),
    toOrg: toOrganizationDto(shipment.toOrg),
    batch: toBatchDto(shipment.batch),
  };
}
