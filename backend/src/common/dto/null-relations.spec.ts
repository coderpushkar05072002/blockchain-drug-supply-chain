import { describe, expect, it } from 'vitest';
import { toBatchDto } from '@/common/dto/batch.dto';
import { toDrugDto } from '@/common/dto/drug.dto';
import { toOrganizationDto } from '@/common/dto/organization.dto';
import { toUserDto } from '@/common/dto/user.dto';

describe('dto null relations', () => {
  it('returns null when a related record has been removed', () => {
    expect(toDrugDto(null)).toBeNull();
    expect(toUserDto(undefined)).toBeNull();
    expect(toOrganizationDto(null)).toBeNull();

    const batch = toBatchDto({
      id: 'batch-1',
      batchNo: 'B-1',
      skuId: null,
      manufacturerOrgId: 'org-1',
      ownerOrgId: null,
      manufactureDate: new Date('2026-01-01'),
      expiryDate: new Date('2027-01-01'),
      quantity: 10,
      status: 'approved',
      createTxHash: null,
      txHash: null,
      createdAt: new Date('2026-01-01'),
      updatedAt: new Date('2026-01-02'),
      drug: null,
      manufacturerOrg: null,
      ownerOrg: null,
    });

    expect(batch?.drug).toBeNull();
    expect(batch?.manufacturer).toBeNull();
    expect(batch?.owner).toBeNull();
  });
});
