"use client";

import { useEffect, useState } from "react";
import { useToast } from "@/components/ui/Feedback";
import Modal from "@/components/ui/Modal";
import { useT } from "@/i18n/client";
import type { Key } from "@/i18n";
import { renewShop } from "@/lib/platform/actions";
import { listPrice, METHODS, MONTH_CHOICES, type PlanPrices } from "@/lib/platform/billing";
import { formatTzs } from "@/lib/ui/format";

export type RenewTarget = { id: string; name: string; plan: string };

const fresh = () => ({ months: "1", method: "MOBILE_MONEY", paidOn: new Date().toISOString().slice(0, 10), discount: "", discountReason: "", reference: "", note: "", idempotencyKey: crypto.randomUUID() });

/** Record a subscription payment for a shop. One idempotency key per opening of the form, so pressing twice records once. */
export default function RenewModal({ shop, plans, onClose, onDone }: { shop: RenewTarget | null; plans: Record<string, PlanPrices>; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const toast = useToast();
  const [f, setF] = useState(fresh);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (shop) {
      setF(fresh());
      setError(undefined);
    }
  }, [shop]);
  if (!shop) return null;
  const plan = plans[shop.plan];
  const price = plan ? listPrice(plan, Number(f.months)) : 0;
  const discount = Number(f.discount) || 0;
  const set = (k: keyof ReturnType<typeof fresh>) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function save() {
    if (!shop) return;
    setBusy(true);
    setError(undefined);
    try {
      const r = await renewShop(shop.id, f);
      if (r.ok) {
        toast(t("platform.renewForm.recorded"));
        onDone();
      } else {
        setError(t(r.error));
      }
    } catch {
      setError(t("platform.err.server"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title={t("platform.renewForm.title", { name: shop.name })} busy={busy} error={error} okLabel={t("platform.renewForm.save")} onClose={onClose} onOk={save}>
      {!plan ? (
        <div className="alert alert-warning mb-0">{t("platform.shopPage.noPlan")}</div>
      ) : (
        <div className="row g-3">
          <div className="col-md-6">
            <label className="form-label">{t("platform.renewForm.months")}</label>
            <select className="form-select" value={f.months} onChange={set("months")}>
              {MONTH_CHOICES.map((m) => <option key={m} value={m}>{t(`platform.renewForm.months${m}` as Key)}</option>)}
            </select>
          </div>
          <div className="col-md-6">
            <label className="form-label">{t("platform.renewForm.method")}</label>
            <select className="form-select" value={f.method} onChange={set("method")}>
              {METHODS.map((m) => <option key={m} value={m}>{t(`platform.method.${m}` as Key)}</option>)}
            </select>
          </div>
          <div className="col-md-6"><label className="form-label">{t("platform.renewForm.paidOn")}</label><input className="form-control" type="date" value={f.paidOn} onChange={set("paidOn")} /></div>
          <div className="col-md-6"><label className="form-label">{t("platform.renewForm.reference")}</label><input className="form-control" value={f.reference} maxLength={100} onChange={set("reference")} /></div>
          <div className="col-md-6"><label className="form-label">{t("platform.renewForm.discount")}</label><input className="form-control" inputMode="numeric" value={f.discount} onChange={set("discount")} /></div>
          <div className="col-md-6"><label className="form-label">{t("platform.renewForm.discountReason")}</label><input className="form-control" value={f.discountReason} maxLength={250} disabled={!discount} onChange={set("discountReason")} /></div>
          <div className="col-12"><label className="form-label">{t("platform.renewForm.note")}</label><input className="form-control" value={f.note} maxLength={500} onChange={set("note")} /></div>
          <div className="col-12 d-flex justify-content-between border-top pt-2">
            <span className="text-muted">{t("platform.renewForm.price")}: {formatTzs(price)}</span>
            <span className="fw-semibold">{t("platform.renewForm.toPay")}: {formatTzs(Math.max(0, price - discount))}</span>
          </div>
        </div>
      )}
    </Modal>
  );
}
