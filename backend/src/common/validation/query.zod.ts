import { z } from 'zod';
import { validDateSchema } from '@/common/validation/validate.zod';

const withDefault = (value: unknown, fallback: unknown) =>
  value === undefined || value === '' ? fallback : value;

export const paginationQuerySchema = z.object({
  page: z.preprocess(
    (value) => withDefault(value, 1),
    z.coerce.number().int().min(1),
  ),
  limit: z.preprocess(
    (value) => withDefault(value, 20),
    z.coerce.number().int().min(1).max(100),
  ),
  sort: z.preprocess(
    (value) => withDefault(value, 'desc'),
    z.enum(['asc', 'desc']),
  ),
  q: z
    .string()
    .trim()
    .max(100)
    .optional()
    .transform((value) => value || undefined),
});

export const idParamSchema = z.object({
  id: z.uuid('A valid id is required'),
});

export const dateRangeQuerySchema = z
  .object({
    startDate: validDateSchema().optional(),
    endDate: validDateSchema(true).optional(),
  })
  .refine(
    (data) =>
      !data.startDate || !data.endDate || data.startDate <= data.endDate,
    { error: 'startDate must be before endDate' },
  );

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
