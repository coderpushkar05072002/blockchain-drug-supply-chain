import { AuditEvent, Organization, User } from '@/db/generated/client/client';
import {
  OrganizationDto,
  toOrganizationDto,
} from '@/common/dto/organization.dto';
import { UserDto, toUserDto } from '@/common/dto/user.dto';

export interface AuditDto {
  id: string;
  index?: number;
  orgId: string | null;
  event: string;
  actorUserId: string | null;
  occurredAt: Date;
  entityType: string;
  entityId: string;
  txReference: string | null;
  metadata: unknown;
  org: OrganizationDto | null;
  actor: UserDto | null;
}

type AuditRefs = AuditEvent & {
  org?: Organization | null;
  actor?: User | null;
};

export function toAuditDto(event: AuditRefs | null | undefined): AuditDto | null {
  if (!event) return null;

  return {
    id: event.id,
    orgId: event.orgId,
    event: event.event,
    actorUserId: event.actorUserId,
    occurredAt: event.occurredAt,
    entityType: event.entityType,
    entityId: event.entityId,
    txReference: event.txReference,
    metadata: event.metadata ?? null,
    org: toOrganizationDto(event.org),
    actor: toUserDto(event.actor),
  };
}
