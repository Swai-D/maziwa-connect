import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (dir: string) => fs.readFileSync(path.join(process.cwd(), "prisma/migrations", dir, "migration.sql"), "utf8");
const sql = read("20261202120000_analytics_schema");
// The views as they stand now: the analysis-consent migration replaced the three definitions. Comments and the role section are not data columns.
const consentSql = read("20261203120000_analysis_consent");
const createViews = (text: string) => [...text.matchAll(/CREATE OR REPLACE VIEW[\s\S]*?;\r?\n/g)].map((m) => m[0]).join("\n");
const views = createViews(consentSql);

describe("analytics views (central source)", () => {
  it("define the three views", () => {
    for (const v of ["analytics.farmers", "analytics.deliveries", "analytics.herd"]) expect(views).toContain(v);
  });
  it("never select a personal column", () => {
    for (const col of ["fullName", "phone", "payoutAccountEnc", "payoutChannel", "email", "passwordHash", "rejectionReason", "recordedById", "approvedById", "number", "tag", "code", "name"]) {
      expect(views, `column ${col} must not be exposed`).not.toMatch(new RegExp(`\\.\\s*"?${col}"?\\b(?!\\s*\\|\\|)`));
    }
  });
  it("only farmers who gave the separate analysis consent appear", () => {
    expect((views.match(/"analysisConsentAt" IS NOT NULL/g) ?? []).length).toBe(3);
    // The payments consent is for paying the farmer; it must no longer open the data for analysis.
    expect(views).not.toMatch(/"consentAt"/);
  });
  it("adds the column without switching anyone on", () => {
    expect(consentSql).toMatch(/ADD COLUMN IF NOT EXISTS "analysisConsentAt" TIMESTAMP\(3\);/);
    expect(consentSql).not.toMatch(/UPDATE\s+"Farmer"/i);
  });
  it("the replacement views expose the same columns as the originals", () => {
    const cols = (text: string) => createViews(text).split("\n").filter((l) => /\sAS\s+\w+,?\s*$/.test(l)).map((l) => l.trim().replace(/,$/, "").split(/\sAS\s+/).pop());
    expect(cols(consentSql)).toEqual(cols(sql));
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
