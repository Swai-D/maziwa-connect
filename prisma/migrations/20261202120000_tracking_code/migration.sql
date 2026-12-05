-- AlterTable
ALTER TABLE "Delivery" ADD COLUMN "trackingCode" TEXT;

-- Give every existing delivery a random code (gen_random_uuid() is built into PostgreSQL 13 and later)
UPDATE "Delivery" SET "trackingCode" = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)) WHERE "trackingCode" IS NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Delivery_trackingCode_key" ON "Delivery"("trackingCode");
