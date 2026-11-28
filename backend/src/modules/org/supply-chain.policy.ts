import { ForbiddenException } from '@nestjs/common';
import { OrgStatus, OrgType } from '@/db/generated/client/client';

export function assertApprovedOrg(status: OrgStatus) {
  if (status !== 'approved') {
    throw new ForbiddenException(
      'Organization must be approved to perform this action',
    );
  }
}

export function assertCanDispatch(type: OrgType) {
  if (type !== 'manufacturer' && type !== 'distributor') {
    throw new ForbiddenException('This organization cannot dispatch shipments');
  }
}

export function assertCanReceive(type: OrgType) {
  if (type !== 'distributor' && type !== 'retailer') {
    throw new ForbiddenException('This organization cannot receive shipments');
  }
}

export function assertDownstreamOrg(type: OrgType) {
  if (type !== 'distributor' && type !== 'retailer') {
    throw new ForbiddenException('Receiver must be a distributor or retailer');
  }
}

export function assertCustodian(ownerOrgId: string | null, orgId: string) {
  if (ownerOrgId !== orgId) {
    throw new ForbiddenException(
      'Only the current custodian can perform this action',
    );
  }
}

export function assertManufacturer(type: OrgType) {
  if (type !== 'manufacturer') {
    throw new ForbiddenException('Only a manufacturer can perform this action');
  }
}
