import { BlockchainTransaction } from '@/db/generated/client/client';

export interface LedgerDto {
  id: string;
  index?: number;
  orgId: string | null;
  submittedByUserId: string | null;
  entityType: string;
  entityId: string;
  contractFunction: string;
  status: BlockchainTransaction['status'];
  txHash: string | null;
  blockNumber: number | null;
  error: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export function toLedgerDto(
  row: BlockchainTransaction | null | undefined,
): LedgerDto | null {
  if (!row) return null;

  return {
    id: row.id,
    orgId: row.orgId,
    submittedByUserId: row.submittedByUserId,
    entityType: row.entityType,
    entityId: row.entityId,
    contractFunction: row.contractFunction,
    status: row.status,
    txHash: row.txHash,
    blockNumber: row.blockNumber,
    error: row.error,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
