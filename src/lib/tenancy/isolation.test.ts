import { describe, expect, it } from "vitest";
import { ALLOWED } from "./allowlist";
import { findUnscoped, scanSource } from "./scan";

/** One organisation must never read or change another's data. Every query on organisation-owned data has to name the
 *  organisation (directly or through a shared scope helper), or be listed in allowlist.ts with a reason. */
describe("organisation isolation", () => {
  const found = findUnscoped();
  const key = (f: { file: string; model: string; op: string }) => `${f.file}::${f.model}.${f.op}`;

  it("has no database query on organisation-owned data without an organisation filter", () => {
    const loose = found.filter((f) => !(key(f) in ALLOWED)).map((f) => `${f.file}:${f.line} ${f.model}.${f.op}`);
    expect(loose, "Add an organizationId filter, or list the call in src/lib/tenancy/allowlist.ts with a reason").toEqual([]);
  });

  it("keeps the allowlist honest: no entry that no longer matches anything", () => {
    const used = new Set(found.map(key));
    expect(Object.keys(ALLOWED).filter((k) => !used.has(k))).toEqual([]);
  });

  it("gives every entry a real reason", () => {
    for (const [k, why] of Object.entries(ALLOWED)) expect(why.length, k).toBeGreaterThan(30);
  });

  it("catches an unscoped query and accepts scoped ones", () => {
    expect(scanSource(`await db.farmer.findMany({ where: { phone: "x" } });`)).toHaveLength(1);
    expect(scanSource(`await tx.delivery.update({ where: { id } , data: {} });`)).toHaveLength(1);
    expect(scanSource(`await db.farmer.findMany({ where: { organizationId: s.organizationId } });`)).toEqual([]);
    expect(scanSource(`await db.delivery.findFirst({ where: { id, ...farmerScope(session) } });`)).toEqual([]);
    expect(scanSource(`const where = { organizationId: o };\nawait db.sms.count({ where });\nawait db.smsMessage.count({ where });`)).toEqual([]);
    expect(scanSource(`await db.farmer.count({ where });`)).toHaveLength(1); // a filter nobody can see being built
    expect(scanSource(`await db.organization.findUnique({ where: { id } });`)).toEqual([]); // not an owned model
  });
});
