
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';

import { AuditEventName } from '@/common/constants/supply-chain';
import { toBatchDto } from '@/common/dto/batch.dto';
import { toConditionDto } from '@/common/dto/condition.dto';
import { toOrganizationDto } from '@/common/dto/organization.dto';
import { toShipmentDto } from '@/common/dto/shipment.dto';
import { toStorageDto } from '@/common/dto/storage.dto';
import {
  BatchInput,
  BatchListQuery,
  DispatchInput,
  TransferInput,
} from '@/common/validation/_index.zod';

import { pageArgs, toPage } from '@/db/paginate';
import { PrismaService } from '@/db/prisma.service';

import { ComplianceService } from '@/modules/_api/compliance.service';
import {
  BlockchainService,
  BlockchainTransactionRevertedError,
} from '@/modules/blockchain/blockchain.service';
import { ConditionService } from '@/modules/org/condition.service';

import {
  assertApprovedOrg,
  assertCanDispatch,
  assertCustodian,
  assertDownstreamOrg,
  assertManufacturer,
} from '@/modules/org/supply-chain.policy';

import {
  batchInclude,
  shipmentInclude,
  visibleBatchWhere,
} from '@/modules/org/visibility';

import { IOrgContext } from '@/types/org.type';

@Injectable()
export class BatchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly compliance: ComplianceService,
    private readonly conditions: ConditionService,
    private readonly blockchain: BlockchainService,
  ) {}
 
  // CREATE BATCH
  async create(
    actorId: string,
    org: IOrgContext['org'],
    input: BatchInput,
  ) {
    assertManufacturer(org.type);
    assertApprovedOrg(org.status);

    // Step 1: Create batch and pending blockchain record in PostgreSQL.
    const { batch, blockchainTx } = await this.prisma.$transaction(
      async (tx) => {
        const drug = await tx.drug.findFirst({
          where: {
            id: input.skuId,
            ownerOrgId: org.id,
          },
        });

        if (!drug) {
          throw new NotFoundException('Drug not found');
        }

        const created = await tx.batch.create({
          data: {
            batchNo: input.batchNo,
            skuId: drug.id,
            manufacturerOrgId: org.id,
            ownerOrgId: org.id,
            manufactureDate: input.manufactureDate,
            expiryDate: input.expiryDate,
            quantity: input.quantity,
            status: 'approved',
          },
          include: batchInclude,
        });

        await tx.qrRecord.create({
          data: {
            qrIdentifier: created.batchNo,
            entityType: 'batch',
            entityId: created.id,
          },
        });

        await tx.custodyTransfer.create({
          data: {
            batchId: created.id,
            toOrgId: org.id,
            quantity: created.quantity,
          },
        });

        await this.compliance.record(tx, {
          orgId: org.id,
          event: AuditEventName.BATCH_CREATED,
          actorUserId: actorId,
          entityType: 'batch',
          entityId: created.id,
        });

        await this.compliance.ensureLowStock(tx, created);

        const pendingTx = await tx.blockchainTransaction.create({
          data: {
            orgId: org.id,
            submittedByUserId: actorId,
            entityType: 'batch',
            entityId: created.id,
            contractFunction: 'createBatch',
            status: 'pending',
            idempotencyKey: `batch-create:${created.id}`,
          },
        });

        return {
          batch: created,
          blockchainTx: pendingTx,
        };
      },
    );

    // Step 2: Submit transaction to blockchain.
    let txHash: string;

    try {
      txHash = await this.blockchain.submitCreateBatchOnChain(
        batch.batchNo,
        batch.quantity,
      );
    } catch (error) {
      // Submission outcome may be uncertain.
      // Keep status pending instead of incorrectly marking it failed.
      await this.prisma.blockchainTransaction.update({
        where: {
          id: blockchainTx.id,
        },
        data: {
          error:
            error instanceof Error
              ? error.message
              : 'Unknown blockchain submission error',
        },
      });

      throw new ServiceUnavailableException(
        'Blockchain submission could not be confirmed. Reconciliation is required.',
      );
    }

    // Step 3: Immediately persist transaction hash.
    await this.prisma.blockchainTransaction.update({
      where: {
        id: blockchainTx.id,
      },
      data: {
        txHash,
        status: 'pending',
      },
    });

    // Step 4: Check transaction receipt.
    let blockchainResult;

    try {
      blockchainResult =
        await this.blockchain.confirmCreateBatchOnChain(
          txHash,
          batch.batchNo,
          batch.quantity,
        );
    } catch (error) {
      if (error instanceof BlockchainTransactionRevertedError) {
        await this.prisma.blockchainTransaction.update({
          where: {
            id: blockchainTx.id,
          },
          data: {
            status: 'failed',
            error: error.message,
          },
        });

        throw new ServiceUnavailableException(
          'Blockchain transaction was reverted.',
        );
      }

      // RPC or confirmation error does not prove transaction failure.
      await this.prisma.blockchainTransaction.update({
        where: {
          id: blockchainTx.id,
        },
        data: {
          error:
            error instanceof Error
              ? error.message
              : 'Transaction confirmation is pending',
        },
      });

      throw new ServiceUnavailableException(
        'Transaction was submitted, but confirmation is currently unavailable. Reconciliation is required.',
      );
    }

    // Step 5: Receipt not available yet. Keep transaction pending.
    if (!blockchainResult) {
      return toBatchDto(batch);
    }

    // Step 6: Persist confirmed transaction and event details.
    await this.prisma.$transaction(async (tx) => {
      await tx.blockchainTransaction.update({
        where: {
          id: blockchainTx.id,
        },
        data: {
          status: 'confirmed',
          txHash: blockchainResult.txHash,
          blockNumber: blockchainResult.blockNumber,
          error: null,
        },
      });

      await tx.batch.update({
        where: {
          id: batch.id,
        },
        data: {
          createTxHash: blockchainResult.txHash,
          onChainBatchId: blockchainResult.batchId,
        },
      });

      await tx.auditEvent.create({
        data: {
          orgId: org.id,
          event: 'BLOCKCHAIN_BATCH_CREATED',
          actorUserId: actorId,
          entityType: 'batch',
          entityId: batch.id,
          txReference: blockchainResult.txHash,
          metadata: {
            onChainBatchId: blockchainResult.batchId,
            productCode: blockchainResult.productCode,
            quantity: blockchainResult.quantity,
            manufacturer: blockchainResult.manufacturer,
            blockNumber: blockchainResult.blockNumber,
          },
        },
      });
    });

    return toBatchDto(batch);
  }

  // RECONCILE BATCH BLOCKCHAIN TRANSACTION
  async reconcileBatchBlockchain(
    orgId: string,
    batchId: string,
  ) {
    // Step 1: Find the batch belonging to this organization.
    const batch = await this.prisma.batch.findFirst({
      where: {
        id: batchId,
        manufacturerOrgId: orgId,
      },
    });

    if (!batch) {
      throw new NotFoundException('Batch not found');
    }

    // Step 2: Find its existing blockchain transaction.
    const blockchainTx =
      await this.prisma.blockchainTransaction.findFirst({
        where: {
          orgId,
          entityType: 'batch',
          entityId: batch.id,
          contractFunction: 'createBatch',
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

    if (!blockchainTx) {
      throw new NotFoundException(
        'Blockchain transaction record not found',
      );
    }

    // Step 3: Do not resubmit if transaction hash is missing.
    if (!blockchainTx.txHash) {
      return {
        batchId: batch.id,
        transactionStatus: 'pending',
        txHash: null,
        message:
          'Transaction hash is missing. Manual investigation is required.',
      };
    }

    // Step 4: Return immediately if already processed.
    if (
      blockchainTx.status === 'confirmed' ||
      blockchainTx.status === 'failed'
    ) {
      return {
        batchId: batch.id,
        transactionStatus: blockchainTx.status,
        txHash: blockchainTx.txHash,
        blockNumber: blockchainTx.blockNumber,
        message: 'Transaction has already been processed.',
      };
    }

    // Step 5: Check the existing transaction on Ethereum.
    let result;

    try {
      result = await this.blockchain.confirmCreateBatchOnChain(
        blockchainTx.txHash,
        batch.batchNo,
        batch.quantity,
      );
    } catch (error) {
      if (error instanceof BlockchainTransactionRevertedError) {
        await this.prisma.blockchainTransaction.update({
          where: {
            id: blockchainTx.id,
          },
          data: {
            status: 'failed',
            error: error.message,
          },
        });

        return {
          batchId: batch.id,
          transactionStatus: 'failed',
          txHash: blockchainTx.txHash,
          message: 'Blockchain transaction was reverted.',
        };
      }

      // Unknown RPC or event error does not prove transaction failure.
      await this.prisma.blockchainTransaction.update({
        where: {
          id: blockchainTx.id,
        },
        data: {
          error:
            error instanceof Error
              ? error.message
              : 'Transaction reconciliation failed',
        },
      });

      throw new ServiceUnavailableException(
        'Unable to verify transaction. Its status remains pending.',
      );
    }

    // Step 6: Transaction has not been mined yet.
    if (!result) {
      return {
        batchId: batch.id,
        transactionStatus: 'pending',
        txHash: blockchainTx.txHash,
        message: 'Transaction is awaiting blockchain confirmation.',
      };
    }

    // Step 7: Persist confirmation and event details.
    await this.prisma.$transaction(async (tx) => {
      await tx.blockchainTransaction.update({
        where: {
          id: blockchainTx.id,
        },
        data: {
          status: 'confirmed',
          txHash: result.txHash,
          blockNumber: result.blockNumber,
          error: null,
        },
      });

      await tx.batch.update({
        where: {
          id: batch.id,
        },
        data: {
          createTxHash: result.txHash,
          onChainBatchId: result.batchId,
        },
      });

      // Prevent duplicate audit events during repeated reconciliation.
      const existingEvent = await tx.auditEvent.findFirst({
        where: {
          txReference: result.txHash,
          event: 'BLOCKCHAIN_BATCH_CREATED',
        },
      });

      if (!existingEvent) {
        await tx.auditEvent.create({
          data: {
            orgId,
            event: 'BLOCKCHAIN_BATCH_CREATED',
            entityType: 'batch',
            entityId: batch.id,
            txReference: result.txHash,
            metadata: {
              onChainBatchId: result.batchId,
              productCode: result.productCode,
              quantity: result.quantity,
              manufacturer: result.manufacturer,
              blockNumber: result.blockNumber,
            },
          },
        });
      }
    });

    return {
      batchId: batch.id,
      transactionStatus: 'confirmed',
      txHash: result.txHash,
      blockNumber: result.blockNumber,
      onChainBatchId: result.batchId,
      message: 'Blockchain transaction successfully confirmed.',
    };
  }



  // LIST BATCHES
  async list(orgId: string, query: BatchListQuery) {
    const where = {
      AND: [
        visibleBatchWhere(orgId),
        ...(query.status ? [{ status: query.status }] : []),
        ...(query.q
          ? [
              {
                batchNo: {
                  contains: query.q,
                  mode: 'insensitive' as const,
                },
              },
            ]
          : []),
      ],
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.batch.findMany({
        where,
        include: batchInclude,
        ...pageArgs(query.page, query.limit),
        orderBy: {
          [query.sortOn]: query.sort,
        },
      }),
      this.prisma.batch.count({ where }),
    ]);

    return toPage(
      rows
        .map((row) => toBatchDto(row))
        .filter((row) => row !== null),
      total,
      query.page,
      query.limit,
    );
  }

  // GET BATCH DETAILS
  async get(orgId: string, id: string) {
    const row = await this.prisma.batch.findFirst({
      where: {
        id,
        AND: [visibleBatchWhere(orgId)],
      },
      include: {
        ...batchInclude,
        shipments: {
          include: shipmentInclude,
          orderBy: {
            createdAt: 'desc',
          },
        },
        conditionReadings: {
          include: {
            result: true,
            recordedBy: true,
          },
          orderBy: {
            recordedAt: 'desc',
          },
          take: 20,
        },
        storageRecords: {
          include: {
            org: true,
            updatedBy: true,
          },
          orderBy: {
            createdAt: 'desc',
          },
          take: 20,
        },
        custodyTransfers: {
          include: {
            fromOrg: true,
            toOrg: true,
          },
          orderBy: {
            transferredAt: 'asc',
          },
        },
      },
    });

    if (!row) {
      throw new NotFoundException('Batch not found');
    }

    return {
      batch: toBatchDto(row),

      shipments: row.shipments
        .map((item) => toShipmentDto(item))
        .filter((item) => item !== null),

      conditions: row.conditionReadings
        .map((item) => toConditionDto(item))
        .filter((item) => item !== null),

      storage: row.storageRecords
        .map((item) => toStorageDto(item))
        .filter((item) => item !== null),

      custody: row.custodyTransfers.map((item) => ({
        id: item.id,
        shipmentId: item.shipmentId,
        quantity: item.quantity,
        transferredAt: item.transferredAt,
        blockchainRef: item.blockchainRef,
        fromOrg: toOrganizationDto(item.fromOrg),
        toOrg: toOrganizationDto(item.toOrg),
      })),
    };
  }

  // DISPATCH SHIPMENT
  async dispatch(
    actorId: string,
    org: IOrgContext['org'],
    batchId: string,
    input: DispatchInput,
  ) {
    assertCanDispatch(org.type);
    assertApprovedOrg(org.status);

    if (input.toOrgId === org.id) {
      throw new ForbiddenException(
        'Cannot dispatch a batch to the same organization',
      );
    }

    // Step 1: Load the batch and validate database custody.
    const batch = await this.prisma.batch.findUnique({
      where: { id: batchId },
      include: { drug: true },
    });

    if (!batch) {
      throw new NotFoundException('Batch not found');
    }

    assertCustodian(batch.ownerOrgId, org.id);

    if (!batch.onChainBatchId) {
      throw new ConflictException(
        'Batch has no confirmed on-chain ID. Reconcile batch creation first.',
      );
    }

    // Step 2: Validate sender and receiver wallet configuration.
    const [sender, receiver] = await Promise.all([
      this.prisma.organization.findUnique({ where: { id: org.id } }),
      this.prisma.organization.findUnique({
        where: { id: input.toOrgId },
      }),
    ]);

    if (!sender?.walletAddress) {
      throw new ConflictException(
        'Sender organization wallet address is not configured',
      );
    }

    if (!receiver) {
      throw new NotFoundException('Receiver organization not found');
    }

    assertDownstreamOrg(receiver.type);
    assertApprovedOrg(receiver.status);

    if (!receiver.walletAddress) {
      throw new ConflictException(
        'Receiver organization wallet address is not configured',
      );
    }

    const signerAddress = await this.blockchain.getWallet().getAddress();

    if (sender.walletAddress.toLowerCase() !== signerAddress.toLowerCase()) {
      throw new ForbiddenException(
        'Backend blockchain signer does not match the sender organization wallet',
      );
    }

    // The contract requires msg.sender to be the batch's current owner.
    try {
      const onChainBatch = await this.blockchain
        .getContract()
        .getBatch(BigInt(batch.onChainBatchId));

      if (
        onChainBatch.currentOwner.toLowerCase() !==
        signerAddress.toLowerCase()
      ) {
        throw new ForbiddenException(
          'Backend signer is not the current on-chain batch owner',
        );
      }
    } catch (error) {
      if (error instanceof ForbiddenException) {
        throw error;
      }

      throw new ServiceUnavailableException(
        'Unable to verify current on-chain batch ownership',
      );
    }

    // Step 3: Create the shipment and pending transaction record atomically.
    const { shipment, blockchainTx } = await this.prisma.$transaction(
      async (tx) => {
        const currentBatch = await tx.batch.findUnique({
          where: { id: batchId },
          include: {
    drug: true,
     },
        });

        if (!currentBatch) {
          throw new NotFoundException('Batch not found');
        }

        assertCustodian(currentBatch.ownerOrgId, org.id);

        const open = await tx.shipment.count({
          where: {
            batchId: currentBatch.id,
            status: 'in_transit',
          },
        });

        if (open > 0) {
          throw new ConflictException(
            'This batch already has a shipment in transit',
          );
        }

        const created = await tx.shipment.create({
          data: {
            batchId: currentBatch.id,
            fromOrgId: org.id,
            toOrgId: receiver.id,
            quantity: currentBatch.quantity,
            vehicleDetails: input.vehicleDetails,
            driverDetails: input.driverDetails,
          },
          include: shipmentInclude,
        });

        await tx.qrRecord.create({
          data: {
            qrIdentifier: created.id,
            entityType: 'shipment',
            entityId: created.id,
          },
        });

        if (
          input.temperature !== undefined &&
          input.humidity !== undefined
        ) {
          await this.conditions.recordReading(tx, actorId, {
            batch: currentBatch,
            temperature: input.temperature,
            humidity: input.humidity,
            shipmentId: created.id,
          });
        }

        await this.compliance.record(tx, {
          orgId: org.id,
          event: AuditEventName.SHIPMENT_DISPATCHED,
          actorUserId: actorId,
          entityType: 'shipment',
          entityId: created.id,
        });

        const pendingTx = await tx.blockchainTransaction.create({
          data: {
            orgId: org.id,
            submittedByUserId: actorId,
            entityType: 'shipment',
            entityId: created.id,
            contractFunction: 'dispatchShipment',
            status: 'pending',
            idempotencyKey: `shipment-dispatch:${created.id}`,
          },
        });

        return {
          shipment: created,
          blockchainTx: pendingTx,
        };
      },
    );

    // Step 4: Submit the on-chain shipment dispatch.
    let txHash: string;

    try {
      txHash = await this.blockchain.submitDispatchShipmentOnChain(
        batch.onChainBatchId,
        receiver.walletAddress,
        shipment.quantity,
      );
    } catch (error) {
      await this.prisma.blockchainTransaction.update({
        where: { id: blockchainTx.id },
        data: {
          error:
            error instanceof Error
              ? error.message
              : 'Unknown blockchain submission error',
        },
      });

      throw new ServiceUnavailableException(
        'Shipment was created, but blockchain submission needs reconciliation. No transaction hash was recorded.',
      );
    }

    // Step 5: Persist the transaction hash immediately.
    await this.prisma.$transaction(async (tx) => {
      await tx.blockchainTransaction.update({
        where: { id: blockchainTx.id },
        data: {
          txHash,
          status: 'pending',
          error: null,
        },
      });

      await tx.shipment.update({
        where: { id: shipment.id },
        data: { dispatchTxHash: txHash },
      });
    });

    // Step 6: Confirm the already-submitted transaction.
    let result;

    try {
      result = await this.blockchain.confirmDispatchShipmentOnChain(
        txHash,
        batch.onChainBatchId,
        signerAddress,
        receiver.walletAddress,
        shipment.quantity,
      );
    } catch (error) {
      if (error instanceof BlockchainTransactionRevertedError) {
        await this.prisma.$transaction(async (tx) => {
          await tx.blockchainTransaction.update({
            where: { id: blockchainTx.id },
            data: {
              status: 'failed',
              error: error.message,
            },
          });

          await tx.shipment.update({
            where: { id: shipment.id },
            data: { status: 'cancelled' },
          });
        });

        throw new ServiceUnavailableException(
          'Shipment dispatch transaction was reverted.',
        );
      }

      // An RPC or event-verification error does not prove a transaction failed.
      await this.prisma.blockchainTransaction.update({
        where: { id: blockchainTx.id },
        data: {
          error:
            error instanceof Error
              ? error.message
              : 'Transaction confirmation is pending',
        },
      });

      throw new ServiceUnavailableException(
        'Shipment transaction was submitted, but confirmation is unavailable. Reconciliation is required.',
      );
    }

    // Step 7: Receipt is not available yet. Keep the transaction pending.
    if (!result) {
      return toShipmentDto(shipment);
    }

    // Step 8: Persist the confirmed on-chain shipment ID and audit event.
    const confirmedShipment = await this.prisma.$transaction(async (tx) => {
      await tx.blockchainTransaction.update({
        where: { id: blockchainTx.id },
        data: {
          status: 'confirmed',
          txHash: result.txHash,
          blockNumber: result.blockNumber,
          error: null,
        },
      });

      const updated = await tx.shipment.update({
        where: { id: shipment.id },
        data: {
          onChainShipmentId: result.shipmentId,
          dispatchTxHash: result.txHash,
        },
        include: shipmentInclude,
      });

      await tx.auditEvent.create({
        data: {
          orgId: org.id,
          event: 'BLOCKCHAIN_SHIPMENT_DISPATCHED',
          actorUserId: actorId,
          entityType: 'shipment',
          entityId: shipment.id,
          txReference: result.txHash,
          metadata: {
            onChainShipmentId: result.shipmentId,
            onChainBatchId: result.batchId,
            from: result.from,
            to: result.to,
            quantity: result.quantity,
            blockNumber: result.blockNumber,
          },
        },
      });

      return updated;
    });

    return toShipmentDto(confirmedShipment);
  }

  // TRANSFER BATCH OWNERSHIP
  async transfer(
    actorId: string,
    org: IOrgContext['org'],
    batchId: string,
    input: TransferInput,
  ) {
    assertCanDispatch(org.type);
    assertApprovedOrg(org.status);

    if (input.toOrgId === org.id) {
      throw new ForbiddenException(
        'Cannot transfer a batch to the same organization',
      );
    }

    const batch = await this.prisma.$transaction(async (tx) => {
      const current = await tx.batch.findUnique({
        where: {
          id: batchId,
        },
        include: batchInclude,
      });

      if (!current) {
        throw new NotFoundException('Batch not found');
      }

      assertCustodian(current.ownerOrgId, org.id);

      const open = await tx.shipment.count({
        where: {
          batchId: current.id,
          status: 'in_transit',
        },
      });

      if (open > 0) {
        throw new ConflictException(
          'Cannot transfer while a shipment is in transit',
        );
      }

      const receiver = await tx.organization.findUnique({
        where: {
          id: input.toOrgId,
        },
      });

      if (!receiver) {
        throw new NotFoundException('Receiver organization not found');
      }

      assertDownstreamOrg(receiver.type);
      assertApprovedOrg(receiver.status);

      const updated = await tx.batch.update({
        where: {
          id: current.id,
        },
        data: {
          ownerOrgId: receiver.id,
          status:
            receiver.type === 'retailer'
              ? 'completed'
              : current.status,
        },
        include: batchInclude,
      });

      await tx.custodyTransfer.create({
        data: {
          batchId: current.id,
          fromOrgId: org.id,
          toOrgId: receiver.id,
          quantity: current.quantity,
        },
      });

      await this.compliance.record(tx, {
        orgId: org.id,
        event: AuditEventName.CUSTODY_TRANSFERRED,
        actorUserId: actorId,
        entityType: 'batch',
        entityId: current.id,
        metadata: {
          toOrgId: receiver.id,
        },
      });

      return updated;
    });

    return toBatchDto(batch);
  }
}
