import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const sql = fs.readFileSync(path.join(process.cwd(), "prisma/migrations/20261202120000_analytics_schema/migration.sql"), "utf8");
// Only the CREATE VIEW statements: comments and the role section are not data columns.
const views = [...sql.matchAll(/CREATE OR REPLACE VIEW[\s\S]*?;\r?\n/g)].map((m) => m[0]).join("\n");

describe("analytics views (central source)", () => {
  it("define the three views", () => {
    for (const v of ["analytics.farmers", "analytics.deliveries", "analytics.herd"]) expect(views).toContain(v);
  });
  it("never select a personal column", () => {
    for (const col of ["fullName", "phone", "payoutAccountEnc", "payoutChannel", "email", "passwordHash", "rejectionReason", "recordedById", "approvedById", "number", "tag", "code", "name"]) {
      expect(views, `column ${col} must not be exposed`).not.toMatch(new RegExp(`\\.\\s*"?${col}"?\\b(?!\\s*\\|\\|)`));
    }
  });
  it("only consented farmers appear", () => {
    expect((views.match(/"consentAt" IS NOT NULL/g) ?? []).length).toBe(3);
  });
  it("ids are replaced by salted hashes", () => {
    expect(views).not.toMatch(/AS (shop_id|farmer_id|center_id)\b/);
    expect(views.match(/sha256\(/g)?.length).toBeGreaterThanOrEqual(8);
  });
  it("has no callable pseudonym function and keeps the salt private", () => {
    expect(sql).not.toMatch(/CREATE (OR REPLACE )?FUNCTION/);
    expect(sql).toContain("REVOKE ALL ON analytics.salt FROM PUBLIC");
    expect(sql).not.toMatch(/GRANT[^;]*analytics\.salt/);
  });
});
