import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  assertApprovedOrg,
  assertCanDispatch,
  assertCanReceive,
  assertCustodian,
  assertDownstreamOrg,
  assertManufacturer,
} from '@/modules/org/supply-chain.policy';

describe('supply chain policy', () => {
  it('allows manufacturers and distributors to dispatch', () => {
    expect(() => assertCanDispatch('manufacturer')).not.toThrow();
    expect(() => assertCanDispatch('distributor')).not.toThrow();
  });

  it('blocks retailers from dispatching', () => {
    expect(() => assertCanDispatch('retailer')).toThrow(ForbiddenException);
  });

  it('allows only distributors and retailers to receive', () => {
    expect(() => assertCanReceive('distributor')).not.toThrow();
    expect(() => assertCanReceive('retailer')).not.toThrow();
    expect(() => assertCanReceive('manufacturer')).toThrow(ForbiddenException);
  });

  it('requires an approved organization and the current custodian', () => {
    expect(() => assertApprovedOrg('pending')).toThrow(ForbiddenException);
    expect(() => assertApprovedOrg('suspended')).toThrow(ForbiddenException);
    expect(() => assertApprovedOrg('approved')).not.toThrow();
    expect(() => assertCustodian('org-1', 'org-2')).toThrow(ForbiddenException);
    expect(() => assertCustodian(null, 'org-1')).toThrow(ForbiddenException);
    expect(() => assertCustodian('org-1', 'org-1')).not.toThrow();
  });

  it('restricts catalog creation and downstream receivers', () => {
    expect(() => assertManufacturer('distributor')).toThrow(ForbiddenException);
    expect(() => assertDownstreamOrg('manufacturer')).toThrow(ForbiddenException);
    expect(() => assertDownstreamOrg('retailer')).not.toThrow();
  });
});
