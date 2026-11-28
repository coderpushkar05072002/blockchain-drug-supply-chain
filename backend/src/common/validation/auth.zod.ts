import { z } from 'zod';
import {
  emailValidationSchema,
  passwordValidationSchema,
  validStringSchema,
} from '@/common/validation/validate.zod';

export const loginSchema = emailValidationSchema.extend({
  password: validStringSchema({ min: 8, max: 99 }),
});

export const acceptInvitationSchema = z.object({
  token: validStringSchema({ min: 20, max: 200 }),
  name: validStringSchema({ min: 2, max: 80 }).optional(),
  password: passwordValidationSchema.shape.password.optional(),
});

export const invitationPreviewQuerySchema = z.object({
  token: validStringSchema({ min: 20, max: 200 }),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;
export type InvitationPreviewQuery = z.infer<
  typeof invitationPreviewQuerySchema
>;
