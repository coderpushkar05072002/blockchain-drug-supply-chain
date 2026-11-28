import { z } from 'zod';
import { validDateSchema } from '@/common/validation/validate.zod';

/**
 * Normalize numeric input: strip non-digit chars except decimal point and minus sign.
 * Accepts string or number. Returns number or NaN if invalid.
 */
function normalizeNumeric(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    // Keep only digits, decimal point, and leading minus
    const cleaned = value.replace(/[^0-9.\-]/g, '');
    return parseFloat(cleaned);
  }
  return NaN;
}

const numericSchema = z
  .union([z.string(), z.number()])
  .transform(normalizeNumeric)
  .refine((v) => !Number.isNaN(v), { message: 'Must be a valid number' });

const optionalNumericSchema = z
  .union([z.string(), z.number()])
  .transform(normalizeNumeric)
  .refine((v) => !Number.isNaN(v), { message: 'Must be a valid number' })
  .optional();

export const iotReadingBodySchema = z.object({
  sensor_id: z.string().min(1, 'sensor_id is required'),
  batchNo: z.string().min(1, 'batchNo is required'),
  temperature: numericSchema,
  humidity: numericSchema,
  location: z
    .object({
      latitude: optionalNumericSchema,
      longitude: optionalNumericSchema,
    })
    .optional(),
});

const withDefault = (value: unknown, fallback: unknown) =>
  value === undefined || value === '' ? fallback : value;

export const iotReadingsQuerySchema = z
  .object({
    page: z.preprocess(
      (v) => withDefault(v, 1),
      z.coerce.number().int().min(1),
    ),
    limit: z.preprocess(
      (v) => withDefault(v, 50),
      z.coerce.number().int().min(1).max(200),
    ),
    sort: z.preprocess((v) => withDefault(v, 'desc'), z.enum(['asc', 'desc'])),
    sensorId: z.string().trim().optional(),
    orgId: z.uuid().optional(),
    startDate: validDateSchema().optional(),
    endDate: validDateSchema(true).optional(),
  })
  .refine(
    (data) =>
      !data.startDate || !data.endDate || data.startDate <= data.endDate,
    { message: 'startDate must be before endDate' },
  );

export const batchNoParamSchema = z.object({
  batchNo: z.string().min(1, 'batchNo is required'),
});

export type IotReadingBody = z.infer<typeof iotReadingBodySchema>;
export type IotReadingsQuery = z.infer<typeof iotReadingsQuerySchema>;
export type BatchNoParam = z.infer<typeof batchNoParamSchema>;
