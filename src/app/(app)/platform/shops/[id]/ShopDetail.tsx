"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/Feedback";
import { useT } from "@/i18n/client";
import { updateShop } from "@/lib/platform/actions";
import type { PlanPrices } from "@/lib/platform/billing";
import RenewModal from "../../RenewModal";

export default function ShopDetail({ shop, owner, plans, deleted }: { shop: { id: string; name: string; plan: string }; owner: { name: string; email: string }; plans: Record<string, PlanPrices>; deleted: boolean }) {
  const t = useT();
  const toast = useToast();
  const router = useRouter();
  const [f, setF] = useState({ name: shop.name, ownerName: owner.name, ownerEmail: owner.email });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [renew, setRenew] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function save() {
    setBusy(true);
    setError(undefined);
    try {
      const r = await updateShop(shop.id, f);
      if (r.ok) {
        toast(t("platform.saved"));
        router.refresh();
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
    <>
      <div className="row g-3">
        <div className="col-12"><label className="form-label">{t("platform.shopPage.name")}</label><input className="form-control" value={f.name} maxLength={80} disabled={deleted} onChange={set("name")} /></div>
        <div className="col-12"><label className="form-label">{t("platform.shopPage.ownerName")}</label><input className="form-control" value={f.ownerName} maxLength={80} disabled={deleted} onChange={set("ownerName")} /></div>
        <div className="col-12"><label className="form-label">{t("platform.shopPage.ownerEmail")}</label><input className="form-control" type="email" value={f.ownerEmail} maxLength={120} disabled={deleted} onChange={set("ownerEmail")} /></div>
        {error && <div className="col-12"><div className="alert alert-danger py-2 mb-0">{error}</div></div>}
        {!deleted && (
          <div className="col-12 d-flex gap-2">
            <button className="btn btn-primary" disabled={busy} onClick={save}>{t("platform.shopPage.save")}</button>
            <button className="btn btn-outline-primary" disabled={busy} onClick={() => setRenew(true)}><i className="bx bx-wallet me-1" />{t("platform.shopPage.recordPayment")}</button>
          </div>
        )}
      </div>
      <RenewModal shop={renew ? shop : null} plans={plans} onClose={() => setRenew(false)} onDone={() => { setRenew(false); router.refresh(); }} />
    </>
  );
}
