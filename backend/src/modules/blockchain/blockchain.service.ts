
import {
  Injectable,
  Logger,
  OnModuleInit,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';

import {
  Contract,
  JsonRpcProvider,
  Wallet,
  TransactionReceipt,
} from 'ethers';

import { ENV } from '@/config/env.validation';
import drugSupplyChainAbi from './abi/DrugSupplyChain.abi.json';

export interface CreateBatchBlockchainResult {
  batchId: string;
  txHash: string;
  blockNumber: number;
  productCode: string;
  quantity: string;
  manufacturer: string;
}

export interface DispatchShipmentBlockchainResult {
  shipmentId: string;
  batchId: string;
  txHash: string;
  blockNumber: number;
  from: string;
  to: string;
  quantity: string;
}

export class BlockchainTransactionRevertedError extends Error {
  constructor(public readonly txHash: string) {
    super(`Blockchain transaction reverted: ${txHash}`);
    this.name = 'BlockchainTransactionRevertedError';
  }
}

@Injectable()
export class BlockchainService implements OnModuleInit {
  private readonly logger = new Logger(BlockchainService.name);

  private provider!: JsonRpcProvider;
  private wallet!: Wallet;
  private contract!: Contract;

  async onModuleInit(): Promise<void> {
    try {
      this.provider = new JsonRpcProvider(
        ENV.BLOCKCHAIN.RPC_URL,
        ENV.BLOCKCHAIN.CHAIN_ID,
      );

      this.wallet = new Wallet(
        ENV.BLOCKCHAIN.PRIVATE_KEY,
        this.provider,
      );

      this.contract = new Contract(
        ENV.BLOCKCHAIN.CONTRACT_ADDRESS,
        drugSupplyChainAbi,
        this.wallet,
      );

      const network = await this.provider.getNetwork();

      if (Number(network.chainId) !== ENV.BLOCKCHAIN.CHAIN_ID) {
        throw new Error('Connected to an unexpected blockchain network');
      }

      const signerAddress = await this.wallet.getAddress();
      const balance = await this.provider.getBalance(signerAddress);
      const nextBatchId = await this.contract.nextBatchId();

      this.logger.log(`Connected to blockchain network: ${network.name}`);
      this.logger.log(`Signer address: ${signerAddress}`);
      this.logger.log(`Signer balance: ${balance.toString()} wei`);
      this.logger.log(`Next batch ID: ${nextBatchId.toString()}`);
    } catch (error) {
      this.logger.error(
        'Blockchain initialization failed',
        error instanceof Error ? error.stack : String(error),
      );

      throw error;
    }
  }

  /**
   * Submit batch creation transaction.
   * Returns transaction hash without waiting for confirmation.
   */
  async submitCreateBatchOnChain(
    productCode: string,
    quantity: number,
  ): Promise<string> {
    if (!productCode?.trim()) {
      throw new BadRequestException('Product code is required');
    }

    if (!Number.isSafeInteger(quantity) || quantity <= 0) {
      throw new BadRequestException(
        'Quantity must be a positive safe integer',
      );
    }

    try {
      this.logger.log(`Submitting blockchain batch: ${productCode}`);

      const transaction = await this.contract.createBatch(
        productCode.trim(),
        BigInt(quantity),
      );

      this.logger.log(
        `Blockchain transaction submitted: ${transaction.hash}`,
      );

      return transaction.hash;
    } catch (error) {
      this.logger.error(
        'Blockchain transaction submission failed',
        error instanceof Error ? error.stack : String(error),
      );

      if (
        error instanceof BadRequestException ||
        error instanceof InternalServerErrorException
      ) {
        throw error;
      }

      throw new InternalServerErrorException(
        'Failed to submit batch creation transaction',
      );
    }
  }

  /**
   * Confirm an already-submitted batch creation transaction.
   * Returns null when transaction is not mined.
   */
  async confirmCreateBatchOnChain(
    txHash: string,
    expectedProductCode: string,
    expectedQuantity: number,
  ): Promise<CreateBatchBlockchainResult | null> {
    if (!/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
      throw new BadRequestException('Invalid transaction hash');
    }

    try {
      const receipt: TransactionReceipt | null =
        await this.provider.getTransactionReceipt(txHash);

      if (!receipt) {
        this.logger.warn(`Transaction is still pending: ${txHash}`);
        return null;
      }

      if (receipt.status !== 1) {
        throw new BlockchainTransactionRevertedError(txHash);
      }

      let batchId: string | undefined;
      let eventProductCode: string | undefined;
      let eventQuantity: string | undefined;
      let eventManufacturer: string | undefined;

      for (const log of receipt.logs) {
        if (
          log.address.toLowerCase() !==
          ENV.BLOCKCHAIN.CONTRACT_ADDRESS.toLowerCase()
        ) {
          continue;
        }

        try {
          const parsed = this.contract.interface.parseLog({
            topics: [...log.topics],
            data: log.data,
          });

          if (parsed?.name === 'BatchCreated') {
            batchId = parsed.args.batchId.toString();
            eventProductCode = parsed.args.productCode;
            eventQuantity = parsed.args.quantity.toString();
            eventManufacturer = parsed.args.manufacturer;
            break;
          }
        } catch {
          // Ignore logs that do not match the contract ABI.
        }
      }

      if (
        !batchId ||
        eventProductCode === undefined ||
        eventQuantity === undefined ||
        !eventManufacturer
      ) {
        throw new Error(
          'BatchCreated event was not found in the successful transaction receipt',
        );
      }

      if (
        eventProductCode !== expectedProductCode.trim() ||
        eventQuantity !== expectedQuantity.toString()
      ) {
        throw new Error(
          'On-chain BatchCreated event does not match the expected batch details',
        );
      }

      const result: CreateBatchBlockchainResult = {
        batchId,
        txHash: receipt.hash,
        blockNumber: receipt.blockNumber,
        productCode: eventProductCode,
        quantity: eventQuantity,
        manufacturer: eventManufacturer,
      };

      this.logger.log(
        `Batch confirmed on-chain. Batch ID: ${batchId}, TX: ${receipt.hash}`,
      );

      return result;
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof BlockchainTransactionRevertedError
      ) {
        throw error;
      }

      this.logger.error(
        'Blockchain transaction confirmation failed',
        error instanceof Error ? error.stack : String(error),
      );

      throw error;
    }
  }

  /**
   * Submit shipment dispatch transaction.
   * Returns transaction hash without waiting for confirmation.
   */
  async submitDispatchShipmentOnChain(
    batchId: string,
    receiver: string,
    quantity: number,
  ): Promise<string> {
    if (!/^\d+$/.test(batchId) || BigInt(batchId) <= 0n) {
      throw new BadRequestException('Invalid on-chain batch ID');
    }

    if (!/^0x[a-fA-F0-9]{40}$/.test(receiver)) {
      throw new BadRequestException('Invalid receiver wallet address');
    }

    if (!Number.isSafeInteger(quantity) || quantity <= 0) {
      throw new BadRequestException(
        'Quantity must be a positive safe integer',
      );
    }

    try {
      this.logger.log(
        `Submitting shipment for on-chain batch: ${batchId}`,
      );

      const transaction = await this.contract.dispatchShipment(
        BigInt(batchId),
        receiver,
        BigInt(quantity),
      );

      this.logger.log(
        `Shipment dispatch transaction submitted: ${transaction.hash}`,
      );

      return transaction.hash;
    } catch (error) {
      this.logger.error(
        'Shipment dispatch submission failed',
        error instanceof Error ? error.stack : String(error),
      );

      if (
        error instanceof BadRequestException ||
        error instanceof InternalServerErrorException
      ) {
        throw error;
      }

      throw new InternalServerErrorException(
        'Failed to submit shipment dispatch transaction',
      );
    }
  }

  /**
   * Confirm an existing shipment dispatch transaction.
   * Returns null if transaction is not mined.
   * Never submits a new transaction.
   */
  async confirmDispatchShipmentOnChain(
    txHash: string,
    expectedBatchId: string,
    expectedFrom: string,
    expectedTo: string,
    expectedQuantity: number,
  ): Promise<DispatchShipmentBlockchainResult | null> {
    if (!/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
      throw new BadRequestException('Invalid transaction hash');
    }

    if (!/^\d+$/.test(expectedBatchId) || BigInt(expectedBatchId) <= 0n) {
      throw new BadRequestException('Invalid expected batch ID');
    }

    if (
      !/^0x[a-fA-F0-9]{40}$/.test(expectedFrom) ||
      !/^0x[a-fA-F0-9]{40}$/.test(expectedTo)
    ) {
      throw new BadRequestException('Invalid expected wallet address');
    }

    if (
      !Number.isSafeInteger(expectedQuantity) ||
      expectedQuantity <= 0
    ) {
      throw new BadRequestException('Invalid expected shipment quantity');
    }

    try {
      const receipt: TransactionReceipt | null =
        await this.provider.getTransactionReceipt(txHash);

      if (!receipt) {
        this.logger.warn(
          `Dispatch transaction is still pending: ${txHash}`,
        );
        return null;
      }

      if (receipt.status !== 1) {
        throw new BlockchainTransactionRevertedError(txHash);
      }

      let shipmentId: string | undefined;
      let eventBatchId: string | undefined;
      let eventFrom: string | undefined;
      let eventTo: string | undefined;
      let eventQuantity: string | undefined;

      for (const log of receipt.logs) {
        if (
          log.address.toLowerCase() !==
          ENV.BLOCKCHAIN.CONTRACT_ADDRESS.toLowerCase()
        ) {
          continue;
        }

        try {
          const parsed = this.contract.interface.parseLog({
            topics: [...log.topics],
            data: log.data,
          });

          if (parsed?.name === 'ShipmentDispatched') {
            shipmentId = parsed.args.shipmentId.toString();
            eventBatchId = parsed.args.batchId.toString();
            eventFrom = parsed.args.from;
            eventTo = parsed.args.to;
            eventQuantity = parsed.args.quantity.toString();
            break;
          }
        } catch {
          // Ignore logs that do not match the contract ABI.
        }
      }

      if (
        !shipmentId ||
        !eventBatchId ||
        !eventFrom ||
        !eventTo ||
        eventQuantity === undefined
      ) {
        throw new Error(
          'ShipmentDispatched event was not found in the successful transaction receipt',
        );
      }

      if (
        eventBatchId !== expectedBatchId ||
        eventFrom.toLowerCase() !== expectedFrom.toLowerCase() ||
        eventTo.toLowerCase() !== expectedTo.toLowerCase() ||
        eventQuantity !== expectedQuantity.toString()
      ) {
        throw new Error(
          'On-chain ShipmentDispatched event does not match expected shipment details',
        );
      }

      const result: DispatchShipmentBlockchainResult = {
        shipmentId,
        batchId: eventBatchId,
        txHash: receipt.hash,
        blockNumber: receipt.blockNumber,
        from: eventFrom,
        to: eventTo,
        quantity: eventQuantity,
      };

      this.logger.log(
        `Shipment confirmed on-chain. Shipment ID: ${shipmentId}, TX: ${receipt.hash}`,
      );

      return result;
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof BlockchainTransactionRevertedError
      ) {
        throw error;
      }

      this.logger.error(
        'Shipment transaction confirmation failed',
        error instanceof Error ? error.stack : String(error),
      );

      throw error;
    }
  }

  getProvider(): JsonRpcProvider {
    return this.provider;
  }

  getWallet(): Wallet {
    return this.wallet;
  }

  getContract(): Contract {
    return this.contract;
  }
}
