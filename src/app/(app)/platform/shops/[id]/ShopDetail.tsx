"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/Feedback";
import { useT } from "@/i18n/client";
import { saveLimits, updateShop } from "@/lib/platform/actions";
import type { PlanPrices } from "@/lib/platform/billing";
import RenewModal from "../../RenewModal";

export default function ShopDetail({ shop, owner, plans, deleted, limits }: { shop: { id: string; name: string; plan: string }; owner: { name: string; email: string }; plans: Record<string, PlanPrices>; deleted: boolean; limits: { users: number | null; farmers: number | null; planUsers: number | null; planFarmers: number | null } }) {
  const t = useT();
  const toast = useToast();
  const router = useRouter();
  const [f, setF] = useState({ name: shop.name, ownerName: owner.name, ownerEmail: owner.email });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [renew, setRenew] = useState(false);
  const [lim, setLim] = useState({ limitUsers: limits.users === null ? "" : String(limits.users), limitFarmers: limits.farmers === null ? "" : String(limits.farmers) });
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

  async function saveLim() {
    setBusy(true);
    setError(undefined);
    try {
      const r = await saveLimits(shop.id, lim);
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
  const fromPlan = (n: number | null) => (n === null ? t("limits.unlimited") : String(n));

  return (
    <>
      <div className="row g-3">
        <div className="col-12"><label className="form-label">{t("platform.shopPage.name")}</label><input className="form-control" value={f.name} maxLength={80} disabled={deleted} onChange={set("name")} /></div>
        <div className="col-12"><label className="form-label">{t("platform.shopPage.ownerName")}</label><input className="form-control" value={f.ownerName} maxLength={80} disabled={deleted} onChange={set("ownerName")} /></div>
        <div className="col-12"><label className="form-label">{t("platform.shopPage.ownerEmail")}</label><input className="form-control" type="email" value={f.ownerEmail} maxLength={120} disabled={deleted} onChange={set("ownerEmail")} /></div>
        <div className="col-12 border-top pt-3">
          <div className="fw-semibold mb-1">{t("platform.shopPage.limitsTitle")}</div>
          <div className="text-muted dx-s mb-2">{t("platform.shopPage.limitsHelp")}</div>
          <div className="row g-2">
            <div className="col-6"><label className="form-label">{t("platform.plansPage.maxUsers")}</label><input className="form-control" inputMode="numeric" value={lim.limitUsers} disabled={deleted} placeholder={t("platform.shopPage.followPlan", { value: fromPlan(limits.planUsers) })} onChange={(e) => setLim((x) => ({ ...x, limitUsers: e.target.value }))} /></div>
            <div className="col-6"><label className="form-label">{t("platform.plansPage.maxFarmers")}</label><input className="form-control" inputMode="numeric" value={lim.limitFarmers} disabled={deleted} placeholder={t("platform.shopPage.followPlan", { value: fromPlan(limits.planFarmers) })} onChange={(e) => setLim((x) => ({ ...x, limitFarmers: e.target.value }))} /></div>
          </div>
          {!deleted && <button className="btn btn-sm btn-light mt-2" disabled={busy} onClick={saveLim}>{t("platform.shopPage.saveLimits")}</button>}
        </div>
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
