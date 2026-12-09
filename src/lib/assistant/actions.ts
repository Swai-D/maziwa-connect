"use server";

import { db } from "@/lib/db";
import { requireSection } from "@/lib/auth/guard";
import { canAccess } from "@/lib/auth/permissions";
import { farmerScope } from "@/lib/farmers/queries";
import { getFigures } from "@/lib/figures";
import { formatLitres, formatTzs, startOfTodayEAT } from "@/lib/ui/format";
import type { Key } from "@/i18n";
import { detectIntent, type Intent } from "./intents";
import { checkLimit, recordFailure, worstLimit } from "@/lib/security/rate-limit";
import { getLlmConfig } from "@/lib/settings/store";
import { buildContext, systemPrompt } from "./context";
import { callModel, type Message } from "./llm";

export type Row = { label: string; value: string; grade?: string };
export type Answer =
  | { ok: true; ai: true; text: string; model: string }
  | { ok: true; ai?: false; intent: Intent; data: Record<string, string | number>; rows: Row[]; notice?: Key }
  | { ok: false; error: Key; notice?: Key };
export type PastTurn = { q: string; a: string };

// Every model call costs the shop money. These counters reuse the shared rate-limit table.
const PER_USER = { max: 40, windowMs: 60 * 60_000 };
const PER_SHOP = { max: 500, windowMs: 24 * 60 * 60_000 };

const pastMessages = (history: unknown, mask: (s: string) => string): Message[] =>
  (Array.isArray(history) ? history.slice(-4) : []).flatMap((h: Partial<PastTurn> | null) =>
    h && typeof h.q === "string" && typeof h.a === "string"
      ? [{ role: "user" as const, content: mask(h.q.slice(0, 500)) }, { role: "assistant" as const, content: mask(h.a.slice(0, 2000)) }]
      : [],
  );

/** Uses the shop's chosen AI model when one is switched on. Otherwise, or if the call fails, the built-in answers. */
export async function ask(question: unknown, history?: unknown): Promise<Answer> {
  const session = await requireSection("assistant", { readsOnly: true });
  const text = typeof question === "string" ? question.trim().slice(0, 500) : "";
  const cfg = text ? await getLlmConfig(session.organizationId) : null;
  if (!cfg) return builtIn(session, text);

  let notice: Key;
  try {
    const keys = [`ai|user|${session.userId}`, `ai|shop|${session.organizationId}`] as const;
    const limit = worstLimit([await checkLimit(keys[0], PER_USER), await checkLimit(keys[1], PER_SHOP)]);
    if (limit === "ok") {
      await recordFailure(keys[0], PER_USER); // counts the attempt, not a failure
      await recordFailure(keys[1], PER_SHOP);
      const { facts, masker } = await buildContext(session, text);
      const messages: Message[] = [...pastMessages(history, masker.mask), { role: "user", content: masker.mask(text) }];
      const r = await callModel({ ...cfg, system: systemPrompt(facts, session.locale ?? "en"), messages });
      if (r.ok) return { ok: true, ai: true, text: masker.unmask(r.text), model: cfg.model };
      notice = `assistant.ai.${r.error}`;
    } else notice = limit === "limited" ? "assistant.ai.limit" : "assistant.ai.down";
  } catch (e) {
    console.error("Assistant model call failed:", e);
    notice = "assistant.ai.down";
  }
  return { ...(await builtIn(session, text)), notice } as Answer;
}

/** Answers from the signed-in person's own figures only (their organisation, and their center for center users). It reads
 *  counts and totals; it never returns phone numbers or payout details and never decides a grade, price or payment. */
async function builtIn(session: Awaited<ReturnType<typeof requireSection>>, question: string): Promise<Answer> {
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
