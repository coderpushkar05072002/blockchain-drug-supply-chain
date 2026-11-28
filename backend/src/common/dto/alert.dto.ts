import { Alert, Organization, User } from '@/db/generated/client/client';
import {
  OrganizationDto,
  toOrganizationDto,
} from '@/common/dto/organization.dto';
import { UserDto, toUserDto } from '@/common/dto/user.dto';

export interface AlertDto {
  id: string;
  index?: number;
  recipientOrgId: string | null;
  recipientUserId: string | null;
  type: Alert['type'];
  severity: Alert['severity'];
  status: Alert['status'];
  entityType: string;
  entityId: string;
  createdAt: Date;
  updatedAt: Date;
  recipientOrg: OrganizationDto | null;
  recipientUser: UserDto | null;
}

type AlertRefs = Alert & {
  recipientOrg?: Organization | null;
  recipientUser?: User | null;
};

export function toAlertDto(alert: AlertRefs | null | undefined): AlertDto | null {
  if (!alert) return null;

  return {
    id: alert.id,
    recipientOrgId: alert.recipientOrgId,
    recipientUserId: alert.recipientUserId,
    type: alert.type,
    severity: alert.severity,
    status: alert.status,
    entityType: alert.entityType,
    entityId: alert.entityId,
    createdAt: alert.createdAt,
    updatedAt: alert.updatedAt,
    recipientOrg: toOrganizationDto(alert.recipientOrg),
    recipientUser: toUserDto(alert.recipientUser),
  };
}
