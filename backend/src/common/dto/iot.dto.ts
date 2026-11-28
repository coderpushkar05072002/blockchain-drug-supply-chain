import type { ConditionOutcome, IotReading } from '@/db/generated/client/client';

export interface IotReadingDto {
  id: string;
  sensorId: string;
  batchNo: string;
  batchId: string | null;
  temperature: number;
  humidity: number;
  latitude: number | null;
  longitude: number | null;
  result: ConditionOutcome | null;
  thresholdRef: string | null;
  breachRef: string | null;
  recordedAt: Date;
}

type IotReadingRefs = IotReading & {
  batch?: { id: string } | null;
};

export function toIotReadingDto(reading: IotReadingRefs): IotReadingDto {
  return {
    id: reading.id,
    sensorId: reading.sensorId,
    batchNo: reading.batchNo,
    batchId: reading.batch?.id ?? null,
    temperature: Number(reading.temperature),
    humidity: Number(reading.humidity),
    latitude: reading.latitude !== null ? Number(reading.latitude) : null,
    longitude: reading.longitude !== null ? Number(reading.longitude) : null,
    result: reading.result,
    thresholdRef: reading.thresholdRef,
    breachRef: reading.breachRef,
    recordedAt: reading.recordedAt,
  };
}
