/*
  Warnings:

  - A unique constraint covering the columns `[on_chain_batch_id]` on the table `batches` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[on_chain_shipment_id]` on the table `shipments` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "batches" ADD COLUMN     "on_chain_batch_id" TEXT;

-- AlterTable
ALTER TABLE "shipments" ADD COLUMN     "on_chain_shipment_id" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "batches_on_chain_batch_id_key" ON "batches"("on_chain_batch_id");

-- CreateIndex
CREATE UNIQUE INDEX "shipments_on_chain_shipment_id_key" ON "shipments"("on_chain_shipment_id");
