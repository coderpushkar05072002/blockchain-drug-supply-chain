import { Prisma } from '@/db/generated/client/client';
import { describe, expect, it } from 'vitest';
import { evaluateThresholds } from '@/modules/org/condition.util';

const drug = {
  tempMin: new Prisma.Decimal('2'),
  tempMax: new Prisma.Decimal('8'),
  humidityMin: new Prisma.Decimal('30'),
  humidityMax: new Prisma.Decimal('60'),
};

describe('condition thresholds', () => {
  it('marks a reading safe when both values are inside the product range', () => {
    const result = evaluateThresholds(drug, 4, 40);
    expect(result.result).toBe('safe');
    expect(result.breachRef).toBeNull();
  });

  it('names the breached measurement', () => {
    const result = evaluateThresholds(drug, 12, 20);
    expect(result.result).toBe('unsafe');
    expect(result.breachRef).toBe('temperature,humidity');
  });
});
