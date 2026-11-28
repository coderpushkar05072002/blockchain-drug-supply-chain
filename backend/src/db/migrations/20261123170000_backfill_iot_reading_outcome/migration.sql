-- Backfill SAFE/UNSAFE for existing IoT readings using linked drug thresholds.
UPDATE "iot_readings" AS ir
SET
  "result" = CASE
    WHEN ir."temperature" < d."temp_min"
      OR ir."temperature" > d."temp_max"
      OR ir."humidity" < d."humidity_min"
      OR ir."humidity" > d."humidity_max"
    THEN 'unsafe'::"ConditionOutcome"
    ELSE 'safe'::"ConditionOutcome"
  END,
  "threshold_ref" = CONCAT(
    'temp:',
    d."temp_min"::text,
    '-',
    d."temp_max"::text,
    ';humidity:',
    d."humidity_min"::text,
    '-',
    d."humidity_max"::text
  ),
  "breach_ref" = NULLIF(
    CONCAT_WS(
      ',',
      CASE
        WHEN ir."temperature" < d."temp_min" OR ir."temperature" > d."temp_max"
        THEN 'temperature'
      END,
      CASE
        WHEN ir."humidity" < d."humidity_min" OR ir."humidity" > d."humidity_max"
        THEN 'humidity'
      END
    ),
    ''
  )
FROM "batches" AS b
INNER JOIN "drugs" AS d ON d."id" = b."sku_id"
WHERE ir."batch_no" = b."batch_no"
  AND ir."result" IS NULL
  AND b."sku_id" IS NOT NULL;
