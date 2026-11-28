import { Prisma } from '@/db/generated/client/client';

type Thresholds = {
  tempMin: Prisma.Decimal;
  tempMax: Prisma.Decimal;
  humidityMin: Prisma.Decimal;
  humidityMax: Prisma.Decimal;
};

export function evaluateThresholds(
  drug: Thresholds,
  temperature: number,
  humidity: number,
) {
  const temp = new Prisma.Decimal(temperature);
  const humidityValue = new Prisma.Decimal(humidity);
  const breaches: string[] = [];

  if (temp.lt(drug.tempMin) || temp.gt(drug.tempMax)) breaches.push('temperature');
  if (humidityValue.lt(drug.humidityMin) || humidityValue.gt(drug.humidityMax)) {
    breaches.push('humidity');
  }

  return {
    result: breaches.length > 0 ? ('unsafe' as const) : ('safe' as const),
    thresholdRef: `temp:${drug.tempMin.toString()}-${drug.tempMax.toString()};humidity:${drug.humidityMin.toString()}-${drug.humidityMax.toString()}`,
    breachRef: breaches.length > 0 ? breaches.join(',') : null,
  };
}
