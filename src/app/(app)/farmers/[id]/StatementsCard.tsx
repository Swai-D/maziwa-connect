"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/Feedback";
import { useT } from "@/i18n/client";
import { issueStatement } from "@/lib/statements/actions";
import { PERIODS, type PeriodKind } from "@/lib/statements/core";

export type StatementItem = { id: string; number: string; from: string; to: string };

export default function StatementsCard({ farmerId, items, canIssue }: { farmerId: string; items: StatementItem[]; canIssue: boolean }) {
  const t = useT();
  const toast = useToast();
  const router = useRouter();
  // Start on three months: "This month" is empty on the 1st, when the month has barely begun.
  const [period, setPeriod] = useState<PeriodKind>("3m");
  const [busy, setBusy] = useState(false);

  async function issue() {
    setBusy(true);
    try {
      const r = await issueStatement(farmerId, period);
      if (r.ok) router.push(`/statement/${r.id}`);
      else toast(t(r.error), "warn");
    } catch {
      toast(t("statement.err.server"), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card dx-card mb-0">
      <div className="card-body">
        <h5 className="card-title mb-1">{t("statement.cardTitle")}</h5>
        <div className="text-muted dx-s mb-3">{t("statement.cardText")}</div>
        {canIssue && (
          <div className="d-flex flex-wrap gap-2 align-items-center mb-3">
            <select className="form-select" style={{ maxWidth: 220 }} value={period} onChange={(e) => setPeriod(e.target.value as PeriodKind)} aria-label={t("statement.period")}>
              {PERIODS.map((p) => (
                <option key={p} value={p}>{t(`statement.period_${p}` as never)}</option>
              ))}
            </select>
            <button className="btn btn-primary" disabled={busy} onClick={issue}>{busy ? t("common.pleaseWait") : t("statement.issue")}</button>
          </div>
        )}
        {items.length === 0 ? (
          <div className="text-muted">{t("statement.none")}</div>
        ) : (
          <ul className="list-unstyled mb-0">
            {items.map((s) => (
              <li key={s.id} className="py-1">
                <Link href={`/statement/${s.id}`}><i className="bx bx-file me-1" />{t("statement.open", { number: s.number, from: s.from, to: s.to })}</Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
