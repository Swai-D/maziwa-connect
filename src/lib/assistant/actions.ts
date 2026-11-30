"use server";

import { db } from "@/lib/db";
import { requireSection } from "@/lib/auth/guard";
import { canAccess } from "@/lib/auth/permissions";
import { farmerScope } from "@/lib/farmers/queries";
import { getFigures } from "@/lib/figures";
import { formatLitres, formatTzs, startOfTodayEAT } from "@/lib/ui/format";
import type { Key } from "@/i18n";
import { detectIntent, type Intent } from "./intents";

export type Row = { label: string; value: string; grade?: string };
export type Answer = { ok: true; intent: Intent; data: Record<string, string | number>; rows: Row[] } | { ok: false; error: Key };

/** Answers from the signed-in person's own figures only (their organisation, and their center for center users). It reads
 *  counts and totals; it never returns phone numbers or payout details and never decides a grade, price or payment. */
export async function ask(question: unknown): Promise<Answer> {
  const session = await requireSection("assistant", { readsOnly: true });
  const intent = detectIntent(question);
  const locale = session.locale ?? "en";
  const scope = farmerScope(session);
  const money = canAccess(session.role, "approvals");
  const none: Answer = { ok: true, intent, data: {}, rows: [] };
  try {
    switch (intent) {
      case "today": {
        const r = (await db.delivery.aggregate({ where: { ...scope, status: { not: "DRAFT" }, createdAt: { gte: startOfTodayEAT() } }, _sum: { litres: true }, _count: { _all: true } })) as { _sum: { litres: unknown }; _count: { _all: number } };
        return { ...none, data: { litres: formatLitres(Number(r._sum.litres ?? 0), locale), count: r._count._all } };
      }
      case "week": {
        const f = await getFigures(session);
        if (!f) return { ok: false, error: "assistant.err.server" };
        const total = f.week.reduce((n, d) => n + d.litres, 0);
        return { ...none, data: { litres: formatLitres(total, locale) }, rows: f.week.map((d) => ({ label: d.day, value: formatLitres(d.litres, locale) })) };
      }
      case "pending": {
        if (!money) return { ok: false, error: "assistant.err.role" };
        const [approve, price] = await Promise.all([db.delivery.count({ where: { ...scope, status: "PENDING_APPROVAL" } }), db.delivery.count({ where: { ...scope, status: "GRADED" } })]);
        return { ...none, data: { approve, price } };
      }
      case "payments": {
        if (!money) return { ok: false, error: "assistant.err.role" };
        const f = await getFigures(session);
        if (!f?.money) return { ok: false, error: "assistant.err.server" };
        return { ...none, data: { approved: formatTzs(f.money.approved, locale), paid: formatTzs(f.money.paid, locale), pending: formatTzs(f.money.pending, locale) } };
      }
      case "grades": {
        const f = await getFigures(session);
        if (!f) return { ok: false, error: "assistant.err.server" };
        return { ...none, rows: f.gradeMix.map((g) => ({ label: "", grade: g.grade, value: `${formatLitres(g.litres, locale)} L · ${g.deliveries}` })) };
      }
      case "farmers": {
        const start = new Date(`${new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 8)}01T00:00:00+03:00`);
        // Sorted here rather than in the query: simpler types, and one month of one shop is a small list.
        const grouped = await db.delivery.groupBy({ by: ["farmerId"], where: { ...scope, status: { not: "DRAFT" }, createdAt: { gte: start } }, _sum: { litres: true } });
        const all = grouped as unknown as { farmerId: string; _sum: { litres: unknown } }[];
        const top = all.sort((a, b) => Number(b._sum.litres ?? 0) - Number(a._sum.litres ?? 0)).slice(0, 5);
        const names = top.length ? ((await db.farmer.findMany({ where: { id: { in: top.map((t) => t.farmerId) }, ...scope }, select: { id: true, fullName: true } })) as { id: string; fullName: string }[]) : [];
        return { ...none, rows: top.map((t) => ({ label: names.find((n) => n.id === t.farmerId)?.fullName ?? "—", value: `${formatLitres(Number(t._sum.litres ?? 0), locale)} L` })) };
      }
      default:
        return none;
    }
  } catch (e) {
    console.error("Assistant failed:", e);
    return { ok: false, error: "assistant.err.server" };
  }
}
