"use server";

import { revalidatePath } from "next/cache";
import { db, type Tx } from "@/lib/db";
import { requireSection } from "@/lib/auth/guard";
import { recordAudit } from "@/lib/audit";
import { farmerScope } from "@/lib/farmers/queries";
import { formatNumber, nextSequence } from "@/lib/sequence";
import { generateCode, seal } from "@/lib/receipts/core";
import { isLocale, type Key } from "@/i18n";
import { eatDay, isPeriod, periodRange, summarize, type StatementData, type StatementRow } from "./core";

export type StatementResult = { ok: true; id: string } | { ok: false; error: Key };

/** Issue a statement for a farmer. Needs the farmer's consent, and a manager or administrator. */
export async function issueStatement(farmerId: unknown, period: unknown): Promise<StatementResult> {
  const session = await requireSection("farmers");
  if (session.role !== "ADMIN" && session.role !== "CENTER_MANAGER") return { ok: false, error: "statement.err.role" };
  if (typeof farmerId !== "string" || !farmerId || !isPeriod(period)) return { ok: false, error: "statement.err.notFound" };
  const range = periodRange(period);
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const out = await db.$transaction(async (tx: Tx): Promise<string | Key> => {
          const f = (await tx.farmer.findFirst({
            where: { id: farmerId, ...farmerScope(session) },
            select: { id: true, fullName: true, code: true, locale: true, consentAt: true, organization: { select: { name: true } }, center: { select: { name: true } } },
          })) as { id: string; fullName: string; code: string; locale: string; consentAt: Date | null; organization: { name: string }; center: { name: string } } | null;
          if (!f) return "statement.err.notFound";
          if (!f.consentAt) return "statement.err.consent";
          const ds = (await tx.delivery.findMany({
            where: { farmerId: f.id, organizationId: session.organizationId, status: { not: "DRAFT" }, createdAt: { gte: new Date(`${range.from}T00:00:00+03:00`), lt: new Date(new Date(`${range.to}T00:00:00+03:00`).getTime() + 86_400_000) } },
            orderBy: { createdAt: "asc" },
            select: { number: true, createdAt: true, litres: true, grade: true, pricePerLitre: true, totalAmount: true, status: true },
          })) as { number: string; createdAt: Date; litres: unknown; grade: string | null; pricePerLitre: unknown; totalAmount: unknown; status: string }[];
          const rows: StatementRow[] = ds.map((d) => ({ number: d.number, date: eatDay(d.createdAt), litres: Number(d.litres), grade: d.grade, pricePerLitre: d.pricePerLitre === null ? null : Number(d.pricePerLitre), total: d.totalAmount === null ? null : Number(d.totalAmount), status: d.status }));
          // Never seal a statement with nothing on it: it prints as a blank page and cannot be corrected afterwards.
          if (!rows.length) return "statement.err.empty";
          const n = await nextSequence(tx, session.organizationId, "statement");
          const number = formatNumber("ST", n);
          const now = new Date();
          const data: StatementData = { v: 1, number, issuedAt: now.toISOString(), organization: f.organization.name, center: f.center.name, farmer: { name: f.fullName, code: f.code }, period: range, rows, totals: summarize(rows) };
          const code = generateCode();
          const s = (await tx.farmerStatement.create({
            data: { organizationId: session.organizationId, farmerId: f.id, number, code, periodFrom: new Date(`${range.from}T00:00:00Z`), periodTo: new Date(`${range.to}T00:00:00Z`), locale: isLocale(f.locale) ? f.locale : "sw", data: JSON.parse(JSON.stringify(data)), checksum: seal(data, code, "statement"), issuedById: session.userId, issuedAt: now },
            select: { id: true },
          })) as { id: string };
          await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "STATEMENT_ISSUE", entity: "FarmerStatement", entityId: s.id, label: `${number} (${f.code})`, changes: null });
          return s.id;
        });
        if (out.includes(".")) return { ok: false, error: out as Key };
        revalidatePath(`/farmers/${farmerId}`);
        return { ok: true, id: out };
      } catch (e) {
        if ((e as { code?: string }).code !== "P2002") throw e; // a clashing code or number: try again
      }
    }
    return { ok: false, error: "statement.err.server" };
  } catch (e) {
    console.error("Issue statement failed:", e);
    return { ok: false, error: "statement.err.server" };
  }
}

/** Log that a statement was printed. */
export async function recordStatementPrint(id: unknown): Promise<void> {
  const session = await requireSection("farmers");
  if (typeof id !== "string" || !id) return;
  try {
    await db.$transaction(async (tx: Tx) => {
      const s = (await tx.farmerStatement.findFirst({ where: { id, organizationId: session.organizationId }, select: { id: true, number: true } })) as { id: string; number: string } | null;
      if (s) await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "STATEMENT_PRINT", entity: "FarmerStatement", entityId: s.id, label: s.number, changes: null });
    });
  } catch (e) {
    console.error("Could not log the statement print:", e);
  }
}
