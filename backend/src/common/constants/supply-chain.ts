export const LOW_STOCK_QUANTITY = 10;

export const PUBLIC_VERIFICATION_DISCLAIMER =
  'Matching a record does not prove the physical pack is genuine.';

export const AuditEventName = {
  ORG_CREATED: 'organization.created',
  ORG_STATUS_CHANGED: 'organization.status_changed',
  USER_INVITED: 'user.invited',
  INVITE_ACCEPTED: 'invitation.accepted',
  INVITE_REVOKED: 'invitation.revoked',
  MEMBERSHIP_UPDATED: 'membership.updated',
  DRUG_CREATED: 'drug.created',
  DRUG_UPDATED: 'drug.updated',
  DRUG_DELETED: 'drug.deleted',
  BATCH_CREATED: 'batch.created',
  SHIPMENT_DISPATCHED: 'shipment.dispatched',
  SHIPMENT_RECEIVED: 'shipment.received',
  SHIPMENT_CANCELLED: 'shipment.cancelled',
  CUSTODY_TRANSFERRED: 'custody.transferred',
  CONDITION_RECORDED: 'condition.recorded',
  CONDITION_BREACH: 'condition.breach',
  STORAGE_UPDATED: 'storage.updated',
  MISMATCH_REPORTED: 'mismatch.reported',
  ALERT_UPDATED: 'alert.updated',
} as const;
