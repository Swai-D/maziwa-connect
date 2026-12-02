-- Record of each database backup run, written by scripts/backup.ts and shown to platform admins.
CREATE TABLE "BackupRun" (
    "id" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL,
    "file" TEXT,
    "bytes" BIGINT,
    "sha256" TEXT,
    "offsite" BOOLEAN NOT NULL DEFAULT false,
    "error" TEXT,

    CONSTRAINT "BackupRun_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "BackupRun_startedAt_idx" ON "BackupRun"("startedAt");
