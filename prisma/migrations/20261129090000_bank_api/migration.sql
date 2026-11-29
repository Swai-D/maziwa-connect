-- CreateTable
CREATE TABLE "BankApiLog" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT,
    "bankClientId" TEXT,
    "direction" TEXT NOT NULL DEFAULT 'IN',
    "method" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "status" INTEGER NOT NULL,
    "ok" BOOLEAN NOT NULL,
    "durationMs" INTEGER NOT NULL,
    "ip" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BankApiLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BankApiLog_organizationId_createdAt_idx" ON "BankApiLog"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "BankApiLog_bankClientId_createdAt_idx" ON "BankApiLog"("bankClientId", "createdAt");
