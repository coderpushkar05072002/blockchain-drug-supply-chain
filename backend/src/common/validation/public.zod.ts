import { z } from 'zod';
import { validStringSchema } from '@/common/validation/validate.zod';

export const verifyParamSchema = z.object({
  identifier: validStringSchema({ min: 1, max: 80 }),
});

export type VerifyParam = z.infer<typeof verifyParamSchema>;
