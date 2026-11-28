-- CreateTable
CREATE TABLE "iot_readings" (
    "id" UUID NOT NULL,
    "sensor_id" TEXT NOT NULL,
    "batch_no" TEXT NOT NULL,
    "temperature" DECIMAL(6,2) NOT NULL,
    "humidity" DECIMAL(6,2) NOT NULL,
    "latitude" DECIMAL(10,6),
    "longitude" DECIMAL(10,6),
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "iot_readings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "iot_readings_batch_no_recorded_at_idx" ON "iot_readings"("batch_no", "recorded_at");

-- CreateIndex
CREATE INDEX "iot_readings_sensor_id_idx" ON "iot_readings"("sensor_id");

-- AddForeignKey
ALTER TABLE "iot_readings" ADD CONSTRAINT "iot_readings_batch_no_fkey" FOREIGN KEY ("batch_no") REFERENCES "batches"("batch_no") ON DELETE RESTRICT ON UPDATE CASCADE;
