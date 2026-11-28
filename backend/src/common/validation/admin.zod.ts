import { AlertStatus, OrgStatus, OrgType } from '@/db/generated/client/client';
import { z } from 'zod';
import { paginationQuerySchema } from '@/common/validation/query.zod';
import {
  validBooleanSchema,
  validDateSchema,
  validEnumSchema,
  validStringSchema,
} from '@/common/validation/validate.zod';

export const createOrganizationSchema = z.object({
  name: validStringSchema({ min: 2, max: 120 }),
  type: validEnumSchema(OrgType, 'type'),
  licenseNo: validStringSchema({ min: 3, max: 64 }),
  walletAddress: validStringSchema({ min: 2, max: 128 }),
});

export const updateOrganizationStatusSchema = z.object({
  status: validEnumSchema(OrgStatus, 'status'),
});

export const assignOrgAdminSchema = z.object({
  email: z.email('Please provide a valid email address').trim().toLowerCase(),
});

export const organizationListQuerySchema = paginationQuerySchema.extend({
  sortOn: z.enum(['createdAt', 'name']).default('createdAt'),
  status: validEnumSchema(OrgStatus, 'status').optional(),
  type: validEnumSchema(OrgType, 'type').optional(),
});

export const userListQuerySchema = paginationQuerySchema.extend({
  sortOn: z.enum(['createdAt', 'name', 'email']).default('createdAt'),
  isActive: validBooleanSchema(),
  role: z.enum(['super_admin', 'org_admin', 'org_staff']).optional(),
});

export const auditListQuerySchema = paginationQuerySchema
  .extend({
    sortOn: z.enum(['occurredAt']).default('occurredAt'),
    event: validStringSchema({ min: 2, max: 80 }).optional(),
    entityType: validStringSchema({ min: 2, max: 40 }).optional(),
    entityId: z.uuid().optional(),
    orgId: z.uuid().optional(),
    startDate: validDateSchema().optional(),
    endDate: validDateSchema(true).optional(),
  })
  .refine(
    (data) =>
      !data.startDate || !data.endDate || data.startDate <= data.endDate,
    { error: 'startDate must be before endDate' },
  );

export const alertUpdateSchema = z.object({
  status: z.enum(['acknowledged', 'resolved']),
});

export const alertListQuerySchema = paginationQuerySchema.extend({
  status: validEnumSchema(AlertStatus, 'status').optional(),
});

export const adminInventoryQuerySchema = z.object({
  orgId: z.uuid().optional(),
});

/** Shared admin list filter by organization */
export const adminOrgScopedListQuerySchema = paginationQuerySchema.extend({
  orgId: z.uuid().optional(),
  status: z.string().trim().min(1).max(40).optional(),
  batchId: z.uuid().optional(),
});

/** Admin list of condition / storage records */
export const adminRecordQuerySchema = paginationQuerySchema.extend({
  batchId: z.uuid().optional(),
  orgId: z.uuid().optional(),
});

export const updateUserSchema = z.object({
  isActive: z.boolean(),
});

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;
export type UpdateOrganizationStatusInput = z.infer<
  typeof updateOrganizationStatusSchema
>;
export type AssignOrgAdminInput = z.infer<typeof assignOrgAdminSchema>;
export type OrganizationListQuery = z.infer<typeof organizationListQuerySchema>;
export type UserListQuery = z.infer<typeof userListQuerySchema>;
export type AuditListQuery = z.infer<typeof auditListQuerySchema>;
export type AlertUpdateInput = z.infer<typeof alertUpdateSchema>;
export type AlertListQuery = z.infer<typeof alertListQuerySchema>;
export type AdminInventoryQuery = z.infer<typeof adminInventoryQuerySchema>;
export type AdminOrgScopedListQuery = z.infer<
  typeof adminOrgScopedListQuerySchema
>;
export type AdminRecordQuery = z.infer<typeof adminRecordQuerySchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
