import {
  ConditionOutcome,
  ConditionReading,
  ConditionResult,
  User,
} from '@/db/generated/client/client';
import { toNumber } from '@/common/dto/decimal';
import { UserDto, toUserDto } from '@/common/dto/user.dto';

export interface ConditionDto {
  id: string;
  index?: number;
  batchId: string;
  shipmentId: string | null;
  temperature: number | null;
  humidity: number | null;
  recordedAt: Date;
  source: ConditionReading['source'];
  result: ConditionOutcome | null;
  thresholdRef: string | null;
  breachRef: string | null;
  recordedBy: UserDto | null;
}

type ReadingRefs = ConditionReading & {
  result?: ConditionResult | null;
  recordedBy?: User | null;
};

export function toConditionDto(
  reading: ReadingRefs | null | undefined,
): ConditionDto | null {
  if (!reading) return null;

  return {
    id: reading.id,
    batchId: reading.batchId,
    shipmentId: reading.shipmentId,
    temperature: toNumber(reading.temperature),
    humidity: toNumber(reading.humidity),
    recordedAt: reading.recordedAt,
    source: reading.source,
    result: reading.result?.result ?? null,
    thresholdRef: reading.result?.thresholdRef ?? null,
    breachRef: reading.result?.breachRef ?? null,
    recordedBy: toUserDto(reading.recordedBy),
  };
}
