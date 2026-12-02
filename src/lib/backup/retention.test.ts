import { describe, expect, it } from "vitest";
import { backupName, parseBackupName, selectKeep, toDelete } from "./retention";

const now = new Date("2026-12-01T12:00:00Z");
const at = (iso: string) => backupName(new Date(iso));

describe("backup names", () => {
  it("round-trips", () => {
    const d = new Date("2026-12-01T02:05:09Z");
    expect(backupName(d)).toBe("maziwa-20261201T020509Z.dump.enc");
    expect(parseBackupName(backupName(d))?.toISOString()).toBe(d.toISOString());
  });
  it("ignores other files", () => {
    expect(parseBackupName("notes.txt")).toBeNull();
    expect(parseBackupName("maziwa-20261201T020509Z.dump.enc.json")).toBeNull();
  });
});

describe("retention", () => {
  it("keeps every backup of the last 24 hours", () => {
    const names = ["2026-12-01T10:00:00Z", "2026-12-01T06:00:00Z", "2026-12-01T00:00:00Z", "2026-11-30T18:00:00Z"].map(at);
    expect([...selectKeep(names, now)].sort()).toEqual([...names].sort());
  });
  it("then keeps one per day", () => {
    const names = ["2026-11-25T18:00:00Z", "2026-11-25T12:00:00Z", "2026-11-25T06:00:00Z"].map(at);
    expect([...selectKeep(names, now)]).toEqual([at("2026-11-25T18:00:00Z")]);
  });
  it("keeps one per week and per month further back", () => {
    const names = ["2026-10-14T02:00:00Z", "2026-10-15T02:00:00Z", "2026-07-02T02:00:00Z", "2026-07-20T02:00:00Z"].map(at);
    const keep = selectKeep(names, now);
    expect(keep.has(at("2026-10-15T02:00:00Z"))).toBe(true); // newest of its month
    expect(keep.has(at("2026-07-20T02:00:00Z"))).toBe(true);
    expect(keep.has(at("2026-07-02T02:00:00Z"))).toBe(false);
  });
  it("drops what is older than a year, but never the newest backup", () => {
    const older = at("2024-01-01T02:00:00Z");
    const newest = at("2025-01-01T02:00:00Z");
    expect(toDelete([older, newest], now)).toEqual([older]);
    expect(selectKeep([older], now).has(older)).toBe(true); // the only backup stays, however old
  });
  it("never deletes files that are not backups", () => {
    expect(toDelete(["README.txt", "x.json"], now)).toEqual([]);
  });
  it("a future-dated file cannot push real backups out", () => {
    const real = at("2026-11-30T06:00:00Z");
    expect(selectKeep([real, at("2027-06-01T00:00:00Z")], now).has(real)).toBe(true);
  });
});
