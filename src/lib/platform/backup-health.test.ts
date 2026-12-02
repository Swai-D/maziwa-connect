import { describe, expect, it } from "vitest";
import { backupHealth, type BackupRow } from "./queries";

const now = new Date("2026-12-02T12:00:00Z");
const run = (hoursAgo: number, status: string): BackupRow => ({ id: String(hoursAgo) + status, startedAt: new Date(now.getTime() - hoursAgo * 3_600_000), status, file: "f", bytes: 1, offsite: status === "OK", error: null });

describe("backupHealth", () => {
  it("none when nothing has run", () => expect(backupHealth([], now)).toBe("NONE"));
  it("ok when the latest run is good and recent", () => expect(backupHealth([run(2, "OK"), run(8, "OK")], now)).toBe("OK"));
  it("stale when the last good one is too old", () => expect(backupHealth([run(20, "OK")], now)).toBe("STALE"));
  it("failed when the latest failed but an earlier good one is recent", () => expect(backupHealth([run(1, "FAILED"), run(5, "OK")], now)).toBe("FAILED"));
  it("offsite failure is its own state", () => expect(backupHealth([run(1, "OFFSITE_FAILED")], now)).toBe("OFFSITE_FAILED"));
  it("only failures is stale", () => expect(backupHealth([run(1, "FAILED"), run(7, "FAILED")], now)).toBe("STALE"));
});
