/** Pure backup-health rules (no database), so they are easy to test. */
export type BackupStatus = "OK" | "OFFSITE_FAILED" | "FAILED" | "STALE" | "NONE";
export type BackupRow = { id: string; startedAt: Date; status: string; file: string | null; bytes: number | null; offsite: boolean; error: string | null };

/** Backups are judged on what the last run did and how long ago the last good one was. */
export function backupHealth(runs: BackupRow[], now = new Date(), maxAgeHours = 12): BackupStatus {
  if (!runs.length) return "NONE";
  const lastGood = runs.find((r) => r.status === "OK" || r.status === "OFFSITE_FAILED");
  if (!lastGood || now.getTime() - lastGood.startedAt.getTime() > maxAgeHours * 3_600_000) return "STALE";
  if (runs[0].status === "FAILED") return "FAILED";
  if (runs[0].status === "OFFSITE_FAILED") return "OFFSITE_FAILED";
  return "OK";
}
