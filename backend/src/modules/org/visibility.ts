import { Prisma } from '@/db/generated/client/client';

export const batchInclude = {
  drug: true,
  manufacturerOrg: true,
  ownerOrg: true,
} satisfies Prisma.BatchInclude;

export const shipmentInclude = {
  fromOrg: true,
  toOrg: true,
  batch: { include: batchInclude },
} satisfies Prisma.ShipmentInclude;

export function visibleBatchWhere(orgId: string): Prisma.BatchWhereInput {
  return {
    OR: [
      { manufacturerOrgId: orgId },
      { ownerOrgId: orgId },
      {
        shipments: {
          some: { OR: [{ fromOrgId: orgId }, { toOrgId: orgId }] },
        },
      },
    ],
  };
}

export function visibleShipmentWhere(orgId: string): Prisma.ShipmentWhereInput {
  return {
    OR: [
      { fromOrgId: orgId },
      { toOrgId: orgId },
      { batch: { manufacturerOrgId: orgId } },
      { batch: { ownerOrgId: orgId } },
    ],
  };
}
