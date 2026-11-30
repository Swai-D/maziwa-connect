"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useConfirm, useToast } from "@/components/ui/Feedback";
import Modal from "@/components/ui/Modal";
import { useT } from "@/i18n/client";
import { deletePlan, savePlan, type PlatformResult } from "@/lib/platform/actions";
import { formatTzs } from "@/lib/ui/format";
import type { PlanRow } from "@/lib/platform/queries";

type Form = { id: string; code: string; name: string; monthlyPrice: string; annualPrice: string; maxUsers: string; maxFarmers: string; maxCenters: string; sortOrder: string; active: boolean };
const EMPTY: Form = { id: "", code: "", name: "", monthlyPrice: "", annualPrice: "", maxUsers: "", maxFarmers: "", maxCenters: "", sortOrder: "0", active: true };
const s = (n: number | null) => (n === null ? "" : String(n));

export default function PlansAdmin({ plans }: { plans: PlanRow[] }) {
  const t = useT();
  const toast = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function run(fn: () => Promise<PlatformResult>, after?: () => void) {
    setBusy(true);
    setError(undefined);
    try {
      const r = await fn();
      if (r.ok) {
        after?.();
        router.refresh();
      } else {
        setError(t(r.error));
        toast(t(r.error), "warn");
      }
    } catch {
      toast(t("platform.err.server"), "error");
    } finally {
      setBusy(false);
    }
  }
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => (f ? { ...f, [k]: e.target.value } : f));
  const limit = (n: number | null) => (n === null ? t("platform.plansPage.unlimited") : n);

  return (
    <div className="card dx-card">
      <div className="card-body">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h5 className="card-title mb-0">{t("platform.plansPage.title")}</h5>
          <button className="btn btn-primary btn-sm" onClick={() => { setError(undefined); setForm({ ...EMPTY }); }}><i className="bx bx-plus me-1" />{t("platform.plansPage.add")}</button>
        </div>
        {plans.length === 0 ? (
          <div className="text-muted">{t("platform.plansPage.empty")}</div>
        ) : (
          <div className="table-responsive">
            <table className="table align-middle mb-0">
              <thead><tr><th>{t("platform.plansPage.name")}</th><th>{t("platform.plansPage.colPrice")}</th><th className="d-none d-md-table-cell">{t("platform.plansPage.colLimits")}</th><th>{t("platform.plansPage.colShops")}</th><th /></tr></thead>
              <tbody>
                {plans.map((p) => (
                  <tr key={p.id} className={p.active ? "" : "text-muted"}>
                    <td className="fw-semibold">{p.name}<div className="text-muted dx-s fw-normal"><code>{p.code}</code>{!p.active && ` · ${t("platform.plansPage.inactive")}`}</div></td>
                    <td className="dx-s">{t("platform.plansPage.perMonth", { price: formatTzs(p.monthlyPrice) })}{p.annualPrice !== null && <div className="text-muted">{t("platform.plansPage.perYear", { price: formatTzs(p.annualPrice) })}</div>}</td>
                    <td className="d-none d-md-table-cell dx-s text-muted">{t("platform.plansPage.maxUsers")}: {limit(p.maxUsers)}<br />{t("platform.plansPage.maxFarmers")}: {limit(p.maxFarmers)}<br />{t("platform.plansPage.maxCenters")}: {limit(p.maxCenters)}</td>
                    <td>{p.shops}</td>
                    <td className="text-end">
                      <div className="d-flex gap-2 justify-content-end">
                        <button className="btn btn-sm btn-light" disabled={busy} onClick={() => { setError(undefined); setForm({ id: p.id, code: p.code, name: p.name, monthlyPrice: String(p.monthlyPrice), annualPrice: s(p.annualPrice), maxUsers: s(p.maxUsers), maxFarmers: s(p.maxFarmers), maxCenters: s(p.maxCenters), sortOrder: String(p.sortOrder), active: p.active }); }}>{t("platform.plansPage.edit")}</button>
                        <button className="btn btn-sm btn-light text-danger" disabled={busy} onClick={async () => { if (await confirm(t("platform.plansPage.deleteConfirm", { name: p.name }), { danger: true })) await run(() => deletePlan(p.id), () => toast(t("platform.saved"))); }}><i className="bx bx-trash" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <Modal open={!!form} title={form?.id ? t("platform.plansPage.edit") : t("platform.plansPage.add")} busy={busy} error={error} okLabel={t("platform.plansPage.save")} onClose={() => setForm(null)} onOk={() => (form ? run(() => savePlan(form.id || null, form), () => { setForm(null); toast(t("platform.saved")); }) : undefined)}>
        {form && (
          <div className="row g-3">
            <div className="col-md-4"><label className="form-label">{t("platform.plansPage.code")}</label><input className="form-control" value={form.code} maxLength={30} onChange={set("code")} placeholder="standard" autoFocus={!form.id} /></div>
            <div className="col-md-8"><label className="form-label">{t("platform.plansPage.name")}</label><input className="form-control" value={form.name} maxLength={60} onChange={set("name")} /></div>
            <div className="col-md-6"><label className="form-label">{t("platform.plansPage.monthly")}</label><input className="form-control" inputMode="numeric" value={form.monthlyPrice} onChange={set("monthlyPrice")} /></div>
            <div className="col-md-6"><label className="form-label">{t("platform.plansPage.annual")}</label><input className="form-control" inputMode="numeric" value={form.annualPrice} onChange={set("annualPrice")} /></div>
            <div className="col-md-4"><label className="form-label">{t("platform.plansPage.maxUsers")}</label><input className="form-control" inputMode="numeric" value={form.maxUsers} onChange={set("maxUsers")} /></div>
            <div className="col-md-4"><label className="form-label">{t("platform.plansPage.maxFarmers")}</label><input className="form-control" inputMode="numeric" value={form.maxFarmers} onChange={set("maxFarmers")} /></div>
            <div className="col-md-4"><label className="form-label">{t("platform.plansPage.maxCenters")}</label><input className="form-control" inputMode="numeric" value={form.maxCenters} onChange={set("maxCenters")} /></div>
            <div className="col-md-4"><label className="form-label">{t("platform.plansPage.sort")}</label><input className="form-control" inputMode="numeric" value={form.sortOrder} onChange={set("sortOrder")} /></div>
            <div className="col-md-8 d-flex align-items-end"><div className="form-check"><input className="form-check-input" type="checkbox" id="pa" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /><label className="form-check-label" htmlFor="pa">{t("platform.plansPage.active")}</label></div></div>
          </div>
        )}
      </Modal>
    </div>
  );
}
