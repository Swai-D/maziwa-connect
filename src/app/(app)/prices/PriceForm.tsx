"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/Feedback";
import { GradeBadge } from "@/components/ui/Display";
import { useT } from "@/i18n/client";
import { savePrices } from "@/lib/prices/actions";
import type { Grade } from "@/lib/grading/engine";

/** Only grades 1–3 can be paid; grade 4 is rejected, so it has no editable price. */
const EDITABLE = ["GRADE_1", "GRADE_2", "GRADE_3"] as const;

export default function PriceForm({ initial }: { initial: Record<Grade, number | null> }) {
  const t = useT();
  const toast = useToast();
  const router = useRouter();
  const [v, setV] = useState<Record<string, string>>(Object.fromEntries(EDITABLE.map((g) => [g, initial[g] === null ? "" : String(initial[g])])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function save() {
    setBusy(true);
    setError(undefined);
    try {
      const res = await savePrices(v);
      if (res.ok) {
        toast(t("prices.saved"));
        router.refresh();
      } else setError(t(res.error));
    } catch {
      setError(t("prices.err.server"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="row">
        {EDITABLE.map((g) => (
          <div key={g} className="col-sm-6 col-lg-3 mb-3">
            <label className="form-label d-flex align-items-center gap-2" htmlFor={`pr-${g}`}>
              <GradeBadge grade={g} t={t} />
            </label>
            <div className="input-group">
              <input id={`pr-${g}`} inputMode="decimal" className="form-control" value={v[g]} onChange={(e) => setV((x) => ({ ...x, [g]: e.target.value }))} />
              <span className="input-group-text">TZS</span>
            </div>
          </div>
        ))}
        <div className="col-sm-6 col-lg-3 mb-3">
          <label className="form-label d-flex align-items-center gap-2" htmlFor="pr-GRADE_4">
            <GradeBadge grade="GRADE_4" t={t} />
          </label>
          <div className="input-group">
            <input id="pr-GRADE_4" className="form-control" value="—" disabled readOnly />
            <span className="input-group-text">TZS</span>
          </div>
          <div className="form-text">{t("prices.notPaid")}</div>
        </div>
      </div>
      <div className="form-text mb-2">{t("prices.grade4")}</div>
      {error && <div className="text-danger mb-2" role="alert">{error}</div>}
      <button className="btn btn-primary" disabled={busy} onClick={save}>{busy ? t("prices.saving") : t("prices.saveBtn")}</button>
      <div className="text-muted dx-s mt-2">{t("prices.note")}</div>
    </>
  );
}
