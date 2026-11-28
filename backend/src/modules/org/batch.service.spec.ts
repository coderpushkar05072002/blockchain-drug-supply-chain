
import {
  ConflictException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';

import { PrismaClient } from '@/db/generated/client/client';

import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  mockDeep,
  type DeepMockProxy,
} from 'vitest-mock-extended';

import { BatchService } from '@/modules/org/batch.service';

import {
  BlockchainService,
  BlockchainTransactionRevertedError,
} from '@/modules/blockchain/blockchain.service';

import { IOrgContext } from '@/types/org.type';

const org = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Maker',
  type: 'manufacturer',
  status: 'approved',
  licenseNo: 'LIC-1',
  walletAddress: null,
} satisfies IOrgContext['org'];

describe('BatchService', () => {
  let prisma: DeepMockProxy<PrismaClient>;
  let service: BatchService;

  const blockchain = {
    submitCreateBatchOnChain: vi.fn(),
    confirmCreateBatchOnChain: vi.fn(),
  } as unknown as BlockchainService;

  beforeEach(() => {
    vi.clearAllMocks();

    prisma = mockDeep<PrismaClient>();

    prisma.$transaction.mockImplementation((callback) =>
      typeof callback === 'function'
        ? callback(prisma)
        : Promise.all(callback),
    );

    service = new BatchService(
      prisma as never,
      {} as never,
      {
        recordReading: vi.fn(),
      } as never,
      blockchain,
    );
  });

  // EXISTING DISPATCH TESTS

  it('refuses dispatch from a retailer before touching the database', async () => {
    await expect(
      service.dispatch(
        'user-1',
        { ...org, type: 'retailer' },
        'batch-1',
        {
          toOrgId: '22222222-2222-4222-8222-222222222222',
          vehicleDetails: 'Van 1',
          driverDetails: 'Driver',
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('refuses dispatch when the caller is not the custodian', async () => {
    prisma.batch.findUnique.mockResolvedValue({
      id: 'batch-1',
      ownerOrgId: 'someone-else',
      drug: null,
    } as never);

    await expect(
      service.dispatch('user-1', org, 'batch-1', {
        toOrgId: '22222222-2222-4222-8222-222222222222',
        vehicleDetails: 'Van 1',
        driverDetails: 'Driver',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('refuses a second shipment while one is already in transit', async () => {
    prisma.batch.findUnique.mockResolvedValue({
      id: 'batch-1',
      ownerOrgId: org.id,
      quantity: 20,
      drug: { id: 'drug-1' },
    } as never);

    prisma.shipment.count.mockResolvedValue(1);

    await expect(
      service.dispatch('user-1', org, 'batch-1', {
        toOrgId: '22222222-2222-4222-8222-222222222222',
        vehicleDetails: 'Van 1',
        driverDetails: 'Driver',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  // BLOCKCHAIN RECONCILIATION TESTS

  it('keeps transaction pending when receipt is not available', async () => {
    prisma.batch.findFirst.mockResolvedValue({
      id: 'batch-1',
      batchNo: 'TEST-BATCH-001',
      quantity: 100,
      manufacturerOrgId: org.id,
    } as never);

    prisma.blockchainTransaction.findFirst.mockResolvedValue({
      id: 'tx-1',
      orgId: org.id,
      entityType: 'batch',
      entityId: 'batch-1',
      contractFunction: 'createBatch',
      status: 'pending',
      txHash: `0x${'a'.repeat(64)}`,
      blockNumber: null,
    } as never);

    blockchain.confirmCreateBatchOnChain = vi.fn().mockResolvedValue(null);

    const result = await service.reconcileBatchBlockchain(
      org.id,
      'batch-1',
    );

    expect(result.transactionStatus).toBe('pending');

    expect(
      blockchain.confirmCreateBatchOnChain,
    ).toHaveBeenCalledOnce();

    expect(
      prisma.blockchainTransaction.update,
    ).not.toHaveBeenCalled();
  });

  it('marks transaction failed when blockchain receipt is reverted', async () => {
    prisma.batch.findFirst.mockResolvedValue({
      id: 'batch-1',
      batchNo: 'TEST-BATCH-001',
      quantity: 100,
      manufacturerOrgId: org.id,
    } as never);

    prisma.blockchainTransaction.findFirst.mockResolvedValue({
      id: 'tx-1',
      status: 'pending',
      txHash: `0x${'b'.repeat(64)}`,
    } as never);

    blockchain.confirmCreateBatchOnChain = vi
      .fn()
      .mockRejectedValue(
        new BlockchainTransactionRevertedError(
          `0x${'b'.repeat(64)}`,
        ),
      );

    const result = await service.reconcileBatchBlockchain(
      org.id,
      'batch-1',
    );

    expect(result.transactionStatus).toBe('failed');

    expect(
      prisma.blockchainTransaction.update,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'tx-1' },
        data: expect.objectContaining({
          status: 'failed',
        }),
      }),
    );
  });

  it('does not submit a new transaction when transaction hash is missing', async () => {
    prisma.batch.findFirst.mockResolvedValue({
      id: 'batch-1',
      batchNo: 'TEST-BATCH-001',
      quantity: 100,
      manufacturerOrgId: org.id,
    } as never);

    prisma.blockchainTransaction.findFirst.mockResolvedValue({
      id: 'tx-1',
      status: 'pending',
      txHash: null,
    } as never);

    const result = await service.reconcileBatchBlockchain(
      org.id,
      'batch-1',
    );

    expect(result.transactionStatus).toBe('pending');
    expect(result.txHash).toBeNull();

    expect(
      blockchain.confirmCreateBatchOnChain,
    ).not.toHaveBeenCalled();

    expect(
      blockchain.submitCreateBatchOnChain,
    ).not.toHaveBeenCalled();
  });

  it('does not process an already confirmed transaction again', async () => {
    prisma.batch.findFirst.mockResolvedValue({
      id: 'batch-1',
      batchNo: 'TEST-BATCH-001',
      quantity: 100,
      manufacturerOrgId: org.id,
    } as never);

    prisma.blockchainTransaction.findFirst.mockResolvedValue({
      id: 'tx-1',
      status: 'confirmed',
      txHash: `0x${'c'.repeat(64)}`,
      blockNumber: 123,
    } as never);

    const result = await service.reconcileBatchBlockchain(
      org.id,
      'batch-1',
    );

    expect(result.transactionStatus).toBe('confirmed');

    expect(
      blockchain.confirmCreateBatchOnChain,
    ).not.toHaveBeenCalled();
  });

  it('persists successful blockchain confirmation and audit event', async () => {
    const txHash = `0x${'d'.repeat(64)}`;

    prisma.batch.findFirst.mockResolvedValue({
      id: 'batch-1',
      batchNo: 'TEST-BATCH-001',
      quantity: 100,
      manufacturerOrgId: org.id,
    } as never);

    prisma.blockchainTransaction.findFirst.mockResolvedValue({
      id: 'tx-1',
      status: 'pending',
      txHash,
    } as never);

    blockchain.confirmCreateBatchOnChain = vi.fn().mockResolvedValue({
      batchId: '1',
      txHash,
      blockNumber: 123,
      productCode: 'TEST-BATCH-001',
      quantity: '100',
      manufacturer: '0x1234567890123456789012345678901234567890',
    });

    prisma.auditEvent.findFirst.mockResolvedValue(null as never);

    const result = await service.reconcileBatchBlockchain(
      org.id,
      'batch-1',
    );

    expect(result.transactionStatus).toBe('confirmed');

    expect(prisma.blockchainTransaction.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'tx-1' },
        data: expect.objectContaining({
          status: 'confirmed',
          txHash,
          blockNumber: 123,
          error: null,
        }),
      }),
    );

    expect(prisma.batch.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'batch-1' },
        data: { createTxHash: txHash },
      }),
    );

    expect(prisma.auditEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          orgId: org.id,
          event: 'BLOCKCHAIN_BATCH_CREATED',
          entityType: 'batch',
          entityId: 'batch-1',
          txReference: txHash,
        }),
      }),
    );
  });
    it('keeps transaction pending when blockchain RPC fails', async () => {
    const txHash = `0x${'e'.repeat(64)}`;

    prisma.batch.findFirst.mockResolvedValue({
      id: 'batch-1',
      batchNo: 'TEST-BATCH-001',
      quantity: 100,
      manufacturerOrgId: org.id,
    } as never);

    prisma.blockchainTransaction.findFirst.mockResolvedValue({
      id: 'tx-1',
      status: 'pending',
      txHash,
    } as never);

    blockchain.confirmCreateBatchOnChain = vi
      .fn()
      .mockRejectedValue(new Error('RPC connection unavailable'));

    await expect(
      service.reconcileBatchBlockchain(org.id, 'batch-1'),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    expect(prisma.blockchainTransaction.update).toHaveBeenCalledWith(
  expect.objectContaining({
    where: { id: 'tx-1' },
    data: expect.objectContaining({
      error: 'RPC connection unavailable',
    }),
  }),
);

    expect(prisma.batch.update).not.toHaveBeenCalled();
    expect(prisma.auditEvent.create).not.toHaveBeenCalled();
  });

});
