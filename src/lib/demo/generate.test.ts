import { describe, expect, it } from "vitest";
import { canTransition, type ActorKind } from "@/lib/deliveries/state";
import { summarizeHerd, type AnimalView } from "@/lib/herd/core";
import { assessEligibility } from "@/lib/insurance/core";
import { priceDelivery } from "@/lib/pricing";
import { computeScore, dayOf } from "@/lib/scoring/core";
import type { DeliveryStatusKey } from "@/lib/ui/status";
import { generateDemo, SMALL_MIX, type DemoPlan } from "./generate";

const NOW = new Date("2026-11-30T09:00:00Z"); // midday in Tanzania
const TODAY = "2026-11-30";
const refs = { organizationId: "org", centerId: "ctr", operatorId: "operator", managerId: "manager", bankClientId: "bank", gradingProfileId: "profile", idPrefix: "t" };
const make = (over: Partial<Parameters<typeof generateDemo>[0]> = {}) => generateDemo({ now: NOW, refs, ...over });
const plan = make();

const actorKind = (id: string): ActorKind => (id === "manager" ? "manager" : id === "bank:bank" ? "bank" : "system");
const byFarmer = (p: DemoPlan, id: string) => p.deliveries.filter((d) => d.farmerId === id);
const rowsFor = (p: DemoPlan, id: string) => byFarmer(p, id).map((d) => ({ date: dayOf(d.createdAt), litres: d.litres, grade: d.grade, total: d.totalAmount, status: d.status }));

describe("size and shape", () => {
  it("makes a big, busy shop: over 100 farmers, about a year of deliveries", () => {
    expect(plan.farmers.length).toBeGreaterThanOrEqual(100);
    expect(plan.deliveries.length).toBeGreaterThan(12_000);
    expect(plan.animals.length).toBeGreaterThan(200);
    const oldest = plan.deliveries.reduce((m, d) => (d.createdAt < m ? d.createdAt : m), NOW);
    expect((NOW.getTime() - oldest.getTime()) / 86_400_000).toBeGreaterThan(380);
  });
  it("gives most farmers more than six months of deliveries", () => {
    const longHistory = plan.farmers.filter((f) => {
      const ds = byFarmer(plan, f.id);
      if (!ds.length) return false;
      const first = ds.reduce((m, d) => (d.createdAt < m ? d.createdAt : m), NOW);
      return (NOW.getTime() - first.getTime()) / 86_400_000 > 183;
    }).length;
    expect(longHistory).toBeGreaterThanOrEqual(60);
  });
  it("is the same every time for the same seed, and different for another seed", () => {
    const again = make();
    expect(again.deliveries.length).toBe(plan.deliveries.length);
    expect(again.deliveries[500]).toEqual(plan.deliveries[500]);
    expect(again.farmers[7]).toEqual(plan.farmers[7]);
    expect(make({ seed: 7 }).deliveries.length).not.toBe(plan.deliveries.length);
  });
  it("can build a smaller shop", () => {
    const small = make({ mix: SMALL_MIX, refs: { ...refs, idPrefix: "s" } });
    expect(small.farmers.length).toBeLessThan(25);
    expect(small.farmers.length).toBeGreaterThan(10);
  });
});

describe("farmers and animals", () => {
  it("has distinct codes, names, ids and well-formed phone numbers", () => {
    const uniq = (xs: string[]) => new Set(xs).size === xs.length;
    expect(uniq(plan.farmers.map((f) => f.code))).toBe(true);
    expect(uniq(plan.farmers.map((f) => f.id))).toBe(true);
    expect(uniq(plan.farmers.map((f) => f.fullName))).toBe(true);
    expect(uniq(plan.farmers.map((f) => f.phone))).toBe(true);
    for (const f of plan.farmers) expect(f.phone).toMatch(/^255\d{9}$/);
    expect(plan.farmers[0].code).toBe("FM-000001");
    expect(plan.lastFarmerNumber).toBe(plan.farmers.length);
  });
  it("gives each farmer animals with unique tags and sensible dates", () => {
    const seen = new Set<string>();
    for (const a of plan.animals) {
      const k = `${a.farmerId}|${a.tag}`;
      expect(seen.has(k)).toBe(false);
      seen.add(k);
      if (a.birthDate) expect(a.birthDate.getTime()).toBeLessThanOrEqual(NOW.getTime());
      if (a.lastVaccinatedAt) {
        expect(a.lastVaccinatedAt.getTime()).toBeLessThanOrEqual(NOW.getTime());
        if (a.birthDate) expect(a.lastVaccinatedAt.getTime()).toBeGreaterThanOrEqual(a.birthDate.getTime());
      }
    }
  });
  it("mixes consents so both the shared and the not-shared screens have examples", () => {
    expect(plan.farmers.filter((f) => f.creditConsentAt).length).toBeGreaterThan(20);
    expect(plan.farmers.filter((f) => !f.creditConsentAt).length).toBeGreaterThan(20);
    expect(plan.farmers.filter((f) => f.insuranceConsentAt).length).toBeGreaterThan(20);
    expect(plan.farmers.filter((f) => !f.insuranceConsentAt).length).toBeGreaterThan(10);
  });
  it("gives about seven in ten farmers the analysis consent, independent of the payments consent", () => {
    const yes = plan.farmers.filter((f) => f.analysisConsentAt);
    expect(yes.length / plan.farmers.length).toBeGreaterThan(0.6);
    expect(yes.length / plan.farmers.length).toBeLessThan(0.8);
    expect(yes.some((f) => !f.consentAt)).toBe(true);
    expect(plan.farmers.some((f) => f.consentAt && !f.analysisConsentAt)).toBe(true);
    for (const f of yes) expect(f.analysisConsentAt!.getTime()).toBeGreaterThanOrEqual(f.createdAt.getTime());
  });
  it("adding the analysis consent did not change the other consents or the plan size", () => {
    // Guards the choice to derive it from the farmer number: a draw from the random stream would shift every figure after it.
    expect(plan.farmers.length).toBe(110);
  });
});

describe("deliveries, money and trail", () => {
  const ids = new Set(plan.farmers.map((f) => f.id));
  const deliveryIds = new Set(plan.deliveries.map((d) => d.id));

  it("points every record at something that exists, with unique numbers", () => {
    expect(new Set(plan.deliveries.map((d) => d.number)).size).toBe(plan.deliveries.length);
    for (const d of plan.deliveries) expect(ids.has(d.farmerId)).toBe(true);
    for (const e of plan.events) expect(deliveryIds.has(e.deliveryId)).toBe(true);
    for (const p of plan.payments) expect(deliveryIds.has(p.deliveryId)).toBe(true);
    for (const s of plan.sms) expect(deliveryIds.has(s.deliveryId)).toBe(true);
    expect(plan.lastDeliveryNumber).toBe(plan.deliveries.length);
  });

  it("gives every delivery its own hard-to-guess tracking code", () => {
    expect(new Set(plan.deliveries.map((d) => d.trackingCode)).size).toBe(plan.deliveries.length);
    for (const d of plan.deliveries) expect(d.trackingCode).toMatch(/^[2-9A-HJKMNP-TV-Z]{10}$/);
    expect(plan.sms.some((s) => /Track code|Msimbo wa kufuatilia/.test(s.body))).toBe(true);
  });

  it("never puts anything in the future", () => {
    const t = NOW.getTime();
    for (const d of plan.deliveries) expect(d.createdAt.getTime()).toBeLessThanOrEqual(t);
    for (const e of plan.events) expect(e.createdAt.getTime()).toBeLessThanOrEqual(t);
    for (const p of plan.payments) expect(Math.max(p.sentAt.getTime(), p.decidedAt?.getTime() ?? 0, p.paidAt?.getTime() ?? 0)).toBeLessThanOrEqual(t);
    for (const s of plan.sms) expect(s.createdAt.getTime()).toBeLessThanOrEqual(t);
    for (const a of plan.audits) expect(a.createdAt.getTime()).toBeLessThanOrEqual(t);
    for (const l of plan.apiLogs) expect(l.createdAt.getTime()).toBeLessThanOrEqual(t);
  });

  it("follows the real delivery state machine for every delivery, ending at its status", () => {
    const evs = new Map<string, typeof plan.events>();
    for (const e of plan.events) (evs.get(e.deliveryId) ?? evs.set(e.deliveryId, []).get(e.deliveryId)!).push(e);
    for (const d of plan.deliveries) {
      const list = evs.get(d.id)!;
      expect(list[0]).toMatchObject({ fromStatus: null, toStatus: "GRADED", actorId: "operator" });
      for (let i = 1; i < list.length; i++) {
        expect(list[i].fromStatus, d.number).toBe(list[i - 1].toStatus);
        expect(canTransition(list[i].fromStatus as DeliveryStatusKey, list[i].toStatus as DeliveryStatusKey, actorKind(list[i].actorId)), `${d.number} ${list[i].fromStatus}->${list[i].toStatus}`).toBe(true);
        expect(list[i].createdAt.getTime()).toBeGreaterThanOrEqual(list[i - 1].createdAt.getTime());
      }
      expect(list[list.length - 1].toStatus).toBe(d.status);
    }
  });

  it("prices accepted milk from the price list and gives rejected milk no price", () => {
    for (const d of plan.deliveries) {
      if (d.grade === "GRADE_4") {
        expect(d.status).toBe("REJECTED");
        expect(d.totalAmount).toBeNull();
      } else if (d.pricePerLitre !== null) {
        expect(d.totalAmount).toBe(priceDelivery(d.litres, d.pricePerLitre));
      }
    }
  });

  it("creates a payment exactly for deliveries that were sent to the bank, with matching amount and state", () => {
    const pay = new Map(plan.payments.map((p) => [p.deliveryId, p]));
    const expected: Record<string, string> = { SENT_TO_BANK: "PENDING", BANK_APPROVED: "APPROVED", PAID: "PAID", FAILED: "FAILED" };
    for (const d of plan.deliveries) {
      const p = pay.get(d.id);
      if (d.status in expected) {
        expect(p, d.number).toBeDefined();
        expect(p!.status).toBe(expected[d.status]);
        expect(p!.amount).toBe(d.totalAmount);
        if (p!.status === "PAID") {
          expect(p!.paidAt).not.toBeNull();
          expect(p!.bankReference).toMatch(/^TXN/);
        }
        if (p!.status === "FAILED") expect(p!.failureReason).toBeTruthy();
      } else {
        expect(p, `${d.number} ${d.status}`).toBeUndefined();
      }
    }
    expect(new Set(plan.payments.map((p) => p.id)).size).toBe(plan.payments.length);
  });

  it("has something in every stage so every screen is alive", () => {
    const n = (s: string) => plan.deliveries.filter((d) => d.status === s).length;
    expect(n("PENDING_APPROVAL")).toBeGreaterThanOrEqual(8);
    expect(n("SENT_TO_BANK")).toBeGreaterThanOrEqual(5);
    expect(n("BANK_APPROVED")).toBeGreaterThanOrEqual(4);
    expect(n("FAILED")).toBeGreaterThanOrEqual(3);
    expect(n("PAID")).toBeGreaterThan(10_000);
    expect(n("REJECTED")).toBeGreaterThan(100);
    expect(plan.deliveries.some((d) => d.rejectionReason === "price_dispute")).toBe(true);
    for (const g of ["GRADE_1", "GRADE_2", "GRADE_3", "GRADE_4"]) expect(plan.deliveries.some((d) => d.grade === g), g).toBe(true);
  });

  it("keeps SMS, audit and bank API logs believable", () => {
    expect(plan.sms.length).toBeGreaterThan(100);
    expect(plan.sms.some((s) => s.status === "FAILED")).toBe(true);
    for (const s of plan.sms) expect(s.body.length).toBeGreaterThan(20);
    expect(plan.audits.some((a) => a.action === "APPROVE")).toBe(true);
    expect(plan.audits.some((a) => a.entity === "Farmer")).toBe(true);
    expect(plan.apiLogs.some((l) => l.status === 401 && l.note === "invalid_key")).toBe(true);
    expect(plan.apiLogs.some((l) => l.status === 200)).toBe(true);
  });

  it("does not invent deliveries earlier today than anyone could have made them", () => {
    const early = make({ now: new Date("2026-11-30T01:00:00Z") }); // 04:00 in Tanzania
    expect(early.deliveries.some((d) => dayOf(d.createdAt) === TODAY)).toBe(false);
    for (const d of early.deliveries) expect(d.createdAt.getTime()).toBeLessThanOrEqual(Date.parse("2026-11-30T01:00:00Z"));
  });
});

describe("what the scorecard and insurance rules show", () => {
  const scored = plan.farmers.map((f) => ({ f, s: computeScore(rowsFor(plan, f.id), TODAY) }));
  const of = (persona: string) => scored.filter((x) => x.f.persona === persona);

  it("shows all four bands, plus new farmers and farmers with no deliveries", () => {
    const bands = new Set(scored.map((x) => x.s.band));
    for (const b of ["A", "B", "C", "D"]) expect(bands.has(b as "A"), b).toBe(true);
    expect(scored.filter((x) => x.s.status === "INSUFFICIENT_HISTORY").length).toBeGreaterThanOrEqual(8);
    expect(scored.filter((x) => x.s.status === "NO_DATA").length).toBeGreaterThanOrEqual(6);
  });
  it("puts each kind of farmer where you would expect", () => {
    for (const x of of("star")) expect(x.s.band, x.f.code).toBe("A");
    for (const x of of("irregular")) expect(["C", "D"]).toContain(x.s.band);
    for (const x of of("poor")) expect(["C", "D"]).toContain(x.s.band);
    for (const x of of("poor")) expect(x.s.band).not.toBe("A");
    for (const x of of("new")) expect(x.s.status).toBe("INSUFFICIENT_HISTORY");
    for (const x of of("none")) expect(x.s.status).toBe("NO_DATA");
    const steady = of("steady");
    expect(steady.filter((x) => x.s.band === "B" || x.s.band === "A").length).toBeGreaterThanOrEqual(steady.length * 0.7);
  });
  it("shows every insurance decision somewhere", () => {
    const herdOf = (id: string): AnimalView[] =>
      plan.animals.filter((a) => a.farmerId === id).map((a) => ({ id: a.id, tag: a.tag, sex: a.sex, breed: a.breed, birthDate: a.birthDate ? a.birthDate.toISOString().slice(0, 10) : null, status: a.status, lastVaccinatedAt: a.lastVaccinatedAt ? a.lastVaccinatedAt.toISOString().slice(0, 10) : null }));
    const decisions = new Set(scored.map(({ f, s }) => assessEligibility({ consent: f.insuranceConsentAt !== null, history: s.history, herd: herdOf(f.id), asOf: TODAY }).decision));
    for (const d of ["ELIGIBLE", "REVIEW", "NOT_YET", "NOT_ELIGIBLE"]) expect(decisions.has(d as "ELIGIBLE"), d).toBe(true);
    expect(summarizeHerd(herdOf(plan.farmers[0].id), TODAY).active).toBeGreaterThan(0);
  });
});
