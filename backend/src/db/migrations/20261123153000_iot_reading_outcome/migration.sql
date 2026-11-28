-- AlterTable
ALTER TABLE "iot_readings" ADD COLUMN "result" "ConditionOutcome",
ADD COLUMN "threshold_ref" TEXT,
ADD COLUMN "breach_ref" TEXT;

-- CreateIndex
CREATE INDEX "iot_readings_result_idx" ON "iot_readings"("result");
