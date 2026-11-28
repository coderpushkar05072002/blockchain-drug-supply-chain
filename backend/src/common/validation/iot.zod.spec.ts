import { describe, expect, it } from 'vitest';
import {
  iotReadingBodySchema,
  iotReadingsQuerySchema,
  batchNoParamSchema,
} from '@/common/validation/iot.zod';

describe('iotReadingBodySchema', () => {
  it('parses valid input with all fields', () => {
    const input = {
      sensor_id: 'DHT22_001',
      batchNo: 'BATCH-001',
      temperature: 25.5,
      humidity: 60.2,
      location: {
        latitude: 28.6139,
        longitude: 77.209,
      },
    };

    const result = iotReadingBodySchema.safeParse(input);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toMatchObject({
        sensor_id: 'DHT22_001',
        batchNo: 'BATCH-001',
        temperature: 25.5,
        humidity: 60.2,
        location: { latitude: 28.6139, longitude: 77.209 },
      });
    }
  });

  it('parses valid input without location', () => {
    const input = {
      sensor_id: 'DHT22_001',
      batchNo: 'BATCH-001',
      temperature: 25.5,
      humidity: 60.2,
    };

    const result = iotReadingBodySchema.safeParse(input);
    expect(result.success).toBe(true);
  });

  it('normalizes string temperature with degree symbol', () => {
    const input = {
      sensor_id: 'DHT22_001',
      batchNo: 'BATCH-001',
      temperature: '25.5°C',
      humidity: 60.2,
    };

    const result = iotReadingBodySchema.safeParse(input);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.temperature).toBe(25.5);
    }
  });

  it('normalizes string humidity with percent symbol', () => {
    const input = {
      sensor_id: 'DHT22_001',
      batchNo: 'BATCH-001',
      temperature: 25.5,
      humidity: '60.2%',
    };

    const result = iotReadingBodySchema.safeParse(input);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.humidity).toBe(60.2);
    }
  });

  it('normalizes location strings', () => {
    const input = {
      sensor_id: 'DHT22_001',
      batchNo: 'BATCH-001',
      temperature: 25.5,
      humidity: 60.2,
      location: {
        latitude: '28.6139deg',
        longitude: '77.209°',
      },
    };

    const result = iotReadingBodySchema.safeParse(input);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.location?.latitude).toBe(28.6139);
      expect(result.data.location?.longitude).toBe(77.209);
    }
  });

  it('handles negative temperature values', () => {
    const input = {
      sensor_id: 'DHT22_001',
      batchNo: 'BATCH-001',
      temperature: '-5.5°C',
      humidity: 60.2,
    };

    const result = iotReadingBodySchema.safeParse(input);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.temperature).toBe(-5.5);
    }
  });

  it('rejects empty sensor_id', () => {
    const input = {
      sensor_id: '',
      batchNo: 'BATCH-001',
      temperature: 25.5,
      humidity: 60.2,
    };

    const result = iotReadingBodySchema.safeParse(input);
    expect(result.success).toBe(false);
  });

  it('rejects empty batchNo', () => {
    const input = {
      sensor_id: 'DHT22_001',
      batchNo: '',
      temperature: 25.5,
      humidity: 60.2,
    };

    const result = iotReadingBodySchema.safeParse(input);
    expect(result.success).toBe(false);
  });

  it('rejects non-numeric temperature', () => {
    const input = {
      sensor_id: 'DHT22_001',
      batchNo: 'BATCH-001',
      temperature: 'not-a-number',
      humidity: 60.2,
    };

    const result = iotReadingBodySchema.safeParse(input);
    expect(result.success).toBe(false);
  });
});

describe('iotReadingsQuerySchema', () => {
  it('provides pagination defaults and leaves dates undefined', () => {
    const result = iotReadingsQuerySchema.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.page).toBe(1);
      expect(result.data.limit).toBe(50);
      expect(result.data.sort).toBe('desc');
      expect(result.data.startDate).toBeUndefined();
      expect(result.data.endDate).toBeUndefined();
    }
  });

  it('accepts only startDate', () => {
    const result = iotReadingsQuerySchema.safeParse({
      startDate: '2026-11-01',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.startDate?.toISOString()).toContain('2026-11-01');
      expect(result.data.endDate).toBeUndefined();
    }
  });

  it('accepts only endDate', () => {
    const result = iotReadingsQuerySchema.safeParse({
      endDate: '2026-11-15',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.startDate).toBeUndefined();
      expect(result.data.endDate?.toISOString()).toContain('2026-11-15');
    }
  });

  it('parses both dates', () => {
    const result = iotReadingsQuerySchema.safeParse({
      startDate: '2026-11-01',
      endDate: '2026-11-15',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.startDate?.toISOString()).toContain('2026-11-01');
      expect(result.data.endDate?.toISOString()).toContain('2026-11-15');
    }
  });

  it('accepts sensorId filter', () => {
    const result = iotReadingsQuerySchema.safeParse({
      sensorId: 'DHT22_001',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.sensorId).toBe('DHT22_001');
    }
  });

  it('allows limit up to 200', () => {
    const result = iotReadingsQuerySchema.safeParse({ limit: 200 });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.limit).toBe(200);
    }
  });

  it('rejects limit above 200', () => {
    const result = iotReadingsQuerySchema.safeParse({ limit: 201 });
    expect(result.success).toBe(false);
  });

  it('rejects startDate after endDate when both are set', () => {
    const result = iotReadingsQuerySchema.safeParse({
      startDate: '2026-11-15',
      endDate: '2026-11-01',
    });
    expect(result.success).toBe(false);
  });

  it('coerces string page and limit to numbers', () => {
    const result = iotReadingsQuerySchema.safeParse({
      page: '2',
      limit: '25',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.page).toBe(2);
      expect(result.data.limit).toBe(25);
    }
  });
});

describe('batchNoParamSchema', () => {
  it('parses valid batchNo', () => {
    const result = batchNoParamSchema.safeParse({ batchNo: 'BATCH-001' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.batchNo).toBe('BATCH-001');
    }
  });

  it('rejects empty batchNo', () => {
    const result = batchNoParamSchema.safeParse({ batchNo: '' });
    expect(result.success).toBe(false);
  });

  it('rejects missing batchNo', () => {
    const result = batchNoParamSchema.safeParse({});
    expect(result.success).toBe(false);
  });
});
