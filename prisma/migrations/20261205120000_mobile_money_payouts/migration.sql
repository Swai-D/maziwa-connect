-- Mobile-money payouts through an aggregator (Selcom). Additive only: existing rows keep working as bank payments.
ALTER TABLE "BankClient" ADD COLUMN IF NOT EXISTS "kind" TEXT NOT NULL DEFAULT 'BANK';
ALTER TABLE "PaymentRequest" ADD COLUMN IF NOT EXISTS "provider" TEXT;
ALTER TABLE "PaymentRequest" ADD COLUMN IF NOT EXISTS "providerStatus" TEXT;
ALTER TABLE "PaymentRequest" ADD COLUMN IF NOT EXISTS "transRef" TEXT;
ALTER TABLE "PaymentRequest" ADD COLUMN IF NOT EXISTS "attempts" INTEGER NOT NULL DEFAULT 0;
