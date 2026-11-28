import { MembershipRole } from '@/db/generated/client/client';
import { z } from 'zod';
import { paginationQuerySchema } from '@/common/validation/query.zod';
import {
  parseUpdateSchema,
  validBooleanSchema,
  validDateSchema,
  validEnumSchema,
  validStringSchema,
} from '@/common/validation/validate.zod';

const range = z.number('Input must be a valid number');

export const inviteSchema = z.object({
  email: z.email('Please provide a valid email address').trim().toLowerCase(),
  role: validEnumSchema(MembershipRole, 'role'),
});

export const membershipUpdateSchema = parseUpdateSchema(
  z.object({
    role: validEnumSchema(MembershipRole, 'role').optional(),
    isActive: validBooleanSchema(),
  }),
);

export const drugSchema = z
  .object({
    skuCode: validStringSchema({ min: 2, max: 64 }),
    name: validStringSchema({ min: 2, max: 160 }),
    tempMin: range,
    tempMax: range,
    humidityMin: range.min(0).max(100),
    humidityMax: range.min(0).max(100),
  })
  .refine((data) => data.tempMin < data.tempMax, {
    error: 'tempMin must be lower than tempMax',
  })
  .refine((data) => data.humidityMin < data.humidityMax, {
    error: 'humidityMin must be lower than humidityMax',
  });

export const drugUpdateSchema = parseUpdateSchema(
  z.object({
    name: validStringSchema({ min: 2, max: 160 }).optional(),
    tempMin: range.optional(),
    tempMax: range.optional(),
    humidityMin: range.min(0).max(100).optional(),
    humidityMax: range.min(0).max(100).optional(),
  }),
);

export const batchSchema = z
  .object({
    batchNo: validStringSchema({ min: 2, max: 64 }),
    skuId: z.uuid('A valid sku id is required'),
    manufactureDate: validDateSchema(),
    expiryDate: validDateSchema(true),
    quantity: z.number().int().positive(),
  })
  .refine((data) => data.expiryDate > data.manufactureDate, {
    error: 'expiryDate must be after manufactureDate',
  });

export const dispatchSchema = z.object({
  toOrgId: z.uuid('A valid organization id is required'),
  vehicleDetails: validStringSchema({ min: 2, max: 200 }),
  driverDetails: validStringSchema({ min: 2, max: 200 }),
  temperature: range.optional(),
  humidity: range.optional(),
});

export const transferSchema = z.object({
  toOrgId: z.uuid('A valid organization id is required'),
});

export const receiveSchema = z.object({
  receivedQuantity: z.number().int().positive(),
  temperature: range.optional(),
  humidity: range.optional(),
});

export const mismatchSchema = z.object({
  receivedQuantity: z.number().int().nonnegative(),
  type: validStringSchema({ min: 2, max: 64 }),
  description: validStringSchema({ min: 2, max: 500 }).optional(),
});

export const conditionSchema = z.object({
  batchId: z.uuid('A valid batch id is required'),
  shipmentId: z.uuid().optional(),
  temperature: range,
  humidity: range,
});

export const breachSchema = conditionSchema.extend({
  note: validStringSchema({ min: 2, max: 300 }).optional(),
});

export const storageSchema = z.object({
  batchId: z.uuid('A valid batch id is required'),
  location: validStringSchema({ min: 2, max: 200 }),
  conditionSummary: validStringSchema({ min: 2, max: 500 }),
});

export const listQuerySchema = paginationQuerySchema.extend({
  sortOn: z.enum(['createdAt', 'name']).default('createdAt'),
});

export const batchListQuerySchema = paginationQuerySchema.extend({
  sortOn: z.enum(['createdAt', 'expiryDate', 'batchNo']).default('createdAt'),
  status: z.enum(['pending', 'approved', 'rejected', 'completed']).optional(),
});

export const shipmentListQuerySchema = paginationQuerySchema.extend({
  sortOn: z.enum(['createdAt', 'dispatchedAt']).default('createdAt'),
  status: z.enum(['in_transit', 'delivered', 'cancelled']).optional(),
  batchId: z.uuid().optional(),
});

export const recordQuerySchema = paginationQuerySchema.extend({
  batchId: z.uuid().optional(),
});

export const scanQuerySchema = z.object({
  identifier: validStringSchema({ min: 1, max: 80 }),
});

export const alertStatusSchema = z.object({
  status: z.enum(['acknowledged', 'resolved']),
});

export type InviteInput = z.infer<typeof inviteSchema>;
export type MembershipUpdateInput = z.infer<typeof membershipUpdateSchema>;
export type DrugInput = z.infer<typeof drugSchema>;
export type DrugUpdateInput = z.infer<typeof drugUpdateSchema>;
export type BatchInput = z.infer<typeof batchSchema>;
export type DispatchInput = z.infer<typeof dispatchSchema>;
export type TransferInput = z.infer<typeof transferSchema>;
export type ReceiveInput = z.infer<typeof receiveSchema>;
export type MismatchInput = z.infer<typeof mismatchSchema>;
export type ConditionInput = z.infer<typeof conditionSchema>;
export type BreachInput = z.infer<typeof breachSchema>;
export type StorageInput = z.infer<typeof storageSchema>;
export type BatchListQuery = z.infer<typeof batchListQuerySchema>;
export type ShipmentListQuery = z.infer<typeof shipmentListQuerySchema>;
export type RecordQuery = z.infer<typeof recordQuerySchema>;
export type ScanQuery = z.infer<typeof scanQuerySchema>;
export type AlertStatusInput = z.infer<typeof alertStatusSchema>;
