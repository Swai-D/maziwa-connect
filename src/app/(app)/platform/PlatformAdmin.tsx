"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useConfirm, useToast } from "@/components/ui/Feedback";
import Modal from "@/components/ui/Modal";
import { useT } from "@/i18n/client";
import type { Key } from "@/i18n";
import { changePlan, createShop, deleteShop, renewShop, resetOwnerPassword, setShopSuspended, type PlatformResult } from "@/lib/platform/actions";
import { PLANS } from "@/lib/platform/plans";

type Shop = { id: string; name: string; plan: string; status: "ACTIVE" | "TRIAL" | "SUSPENDED"; deleted: boolean; access: "active" | "grace" | "readonly" | "suspended"; daysLeft: number | null; ends: string | null; users: number; farmers: number; deliveries: number; last: string | null };
const TONE = { active: "success", grace: "warning", readonly: "warning", suspended: "danger" } as const;
const EMPTY = { name: "", centerName: "", region: "", ownerName: "", ownerEmail: "", plan: "standard", trialDays: "14" };

export default function PlatformAdmin({ shops }: { shops: Shop[] }) {
  const t = useT();
  const toast = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [form, setForm] = useState<typeof EMPTY | null>(null);
  const [renew, setRenew] = useState<{ shop: Shop; days: string } | null>(null);
  const [del, setDel] = useState<{ shop: Shop; typed: string } | null>(null);
  const [secret, setSecret] = useState<{ text: string; value: string } | null>(null);

  async function run(fn: () => Promise<PlatformResult>, after?: (r: Extract<PlatformResult, { ok: true }>) => void) {
    setBusy(true);
    setError(undefined);
    try {
      const r = await fn();
      if (r.ok) {
        after?.(r);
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

  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm((f) => (f ? { ...f, [k]: e.target.value } : f));

  return (
    <div className="card dx-card">
      <div className="card-body">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h5 className="card-title mb-0">{t("platform.listTitle")}</h5>
          <button className="btn btn-primary btn-sm" onClick={() => { setError(undefined); setForm({ ...EMPTY }); }}>
            <i className="bx bx-plus me-1" />{t("platform.add")}
          </button>
        </div>
        {shops.length === 0 ? (
          <div className="text-muted">{t("platform.empty")}</div>
        ) : (
          <div className="table-responsive">
            <table className="table align-middle mb-0">
              <thead>
                <tr>
                  <th>{t("platform.col.shop")}</th>
                  <th>{t("platform.col.access")}</th>
                  <th className="d-none d-md-table-cell">{t("platform.col.ends")}</th>
                  <th className="d-none d-lg-table-cell">{t("platform.col.usage")}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {shops.map((s) => {
                  const label = s.deleted ? t("platform.status.DELETED") : t(`platform.access.${s.access}` as Key);
                  const tone = s.deleted ? "secondary" : TONE[s.access];
                  return (
                    <tr key={s.id} className={s.deleted ? "text-muted" : ""}>
                      <td className="fw-semibold">
                        {s.name}
                        <div className="text-muted dx-s fw-normal">{t(`platform.plans.${s.plan}` as Key)} · {t(`platform.status.${s.status}` as Key)}</div>
                      </td>
                      <td><span className={`badge bg-${tone}-subtle text-${tone}`}>{label}</span></td>
                      <td className="d-none d-md-table-cell dx-s">
                        {s.ends ?? t("platform.noEnd")}
                        {s.daysLeft !== null && s.daysLeft >= 0 && <div className="text-muted">{t("platform.daysLeft", { n: s.daysLeft })}</div>}
                      </td>
                      <td className="d-none d-lg-table-cell text-muted dx-s">
                        {t("platform.usage", { users: s.users, farmers: s.farmers, deliveries: s.deliveries })}
                        <div>{t("platform.col.last")}: {s.last ?? t("platform.never")}</div>
                      </td>
                      <td className="text-end">
                        {!s.deleted && (
                          <div className="d-flex gap-2 justify-content-end flex-wrap">
                            <button className="btn btn-sm btn-light" disabled={busy} onClick={() => { setError(undefined); setRenew({ shop: s, days: "30" }); }}>{t("platform.action.renew")}</button>
                            <select className="form-select form-select-sm w-auto" disabled={busy} value={s.plan} aria-label={t("platform.action.plan")} onChange={(e) => run(() => changePlan(s.id, e.target.value), () => toast(t("platform.saved")))}>
                              {PLANS.map((p) => <option key={p} value={p}>{t(`platform.plans.${p}` as Key)}</option>)}
                            </select>
                            <button
                              className={`btn btn-sm ${s.status === "SUSPENDED" ? "btn-outline-success" : "btn-outline-danger"}`}
                              disabled={busy}
                              onClick={async () => {
                                const off = s.status !== "SUSPENDED";
                                if (await confirm(t(off ? "platform.confirm.suspend" : "platform.confirm.resume", { name: s.name }), { danger: off })) await run(() => setShopSuspended(s.id, off), () => toast(t("platform.saved")));
                              }}
                            >
                              {s.status === "SUSPENDED" ? t("platform.action.resume") : t("platform.action.suspend")}
                            </button>
                            <button
                              className="btn btn-sm btn-light"
                              disabled={busy}
                              onClick={async () => {
                                if (await confirm(t("platform.confirm.reset", { name: s.name }), { icon: "bx-key" })) await run(() => resetOwnerPassword(s.id), (r) => r.password && setSecret({ text: t("platform.action.reset"), value: r.password }));
                              }}
                            >
                              <i className="bx bx-key" title={t("platform.action.reset")} />
                            </button>
                            <button className="btn btn-sm btn-light text-danger" disabled={busy} onClick={() => { setError(undefined); setDel({ shop: s, typed: "" }); }} title={t("platform.action.delete")}>
                              <i className="bx bx-trash" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={!!form}
        title={t("platform.form.title")}
        busy={busy}
        error={error}
        okLabel={t("platform.form.create")}
        onClose={() => setForm(null)}
        onOk={() => (form ? run(() => createShop(form), (r) => { setSecret({ text: t("platform.created.text", { email: form.ownerEmail.trim().toLowerCase() }), value: r.password ?? "" }); setForm(null); }) : undefined)}
      >
        {form && (
          <div className="row g-3">
            <div className="col-12"><label className="form-label">{t("platform.form.name")}</label><input className="form-control" value={form.name} maxLength={80} onChange={set("name")} autoFocus /></div>
            <div className="col-md-7"><label className="form-label">{t("platform.form.center")}</label><input className="form-control" value={form.centerName} maxLength={80} onChange={set("centerName")} placeholder="Main Center" /></div>
            <div className="col-md-5"><label className="form-label">{t("platform.form.region")}</label><input className="form-control" value={form.region} maxLength={60} onChange={set("region")} /></div>
            <div className="col-md-6"><label className="form-label">{t("platform.form.ownerName")}</label><input className="form-control" value={form.ownerName} maxLength={80} onChange={set("ownerName")} /></div>
            <div className="col-md-6"><label className="form-label">{t("platform.form.ownerEmail")}</label><input className="form-control" type="email" value={form.ownerEmail} maxLength={120} onChange={set("ownerEmail")} /></div>
            <div className="col-md-6"><label className="form-label">{t("platform.form.plan")}</label><select className="form-select" value={form.plan} onChange={set("plan")}>{PLANS.map((p) => <option key={p} value={p}>{t(`platform.plans.${p}` as Key)}</option>)}</select></div>
            <div className="col-md-6"><label className="form-label">{t("platform.form.trialDays")}</label><input className="form-control" inputMode="numeric" value={form.trialDays} onChange={set("trialDays")} /></div>
          </div>
        )}
      </Modal>

      <Modal
        open={!!renew}
        title={renew ? t("platform.renew.title", { name: renew.shop.name }) : ""}
        busy={busy}
        error={error}
        onClose={() => setRenew(null)}
        onOk={() => (renew ? run(() => renewShop(renew.shop.id, renew.days), () => { setRenew(null); toast(t("platform.saved")); }) : undefined)}
      >
        {renew && (
          <>
            <label className="form-label">{t("platform.renew.days")}</label>
            <input className="form-control" inputMode="numeric" value={renew.days} onChange={(e) => setRenew({ ...renew, days: e.target.value })} autoFocus />
            <div className="text-muted dx-s mt-1">{t("platform.renew.help")}</div>
          </>
        )}
      </Modal>

      <Modal
        open={!!del}
        title={del ? t("platform.action.delete") : ""}
        busy={busy}
        error={error}
        onClose={() => setDel(null)}
        onOk={() => (del ? run(() => deleteShop(del.shop.id, del.typed), () => { setDel(null); toast(t("platform.saved")); }) : undefined)}
      >
        {del && (
          <>
            <div className="alert alert-danger py-2">{t("platform.confirm.delete", { name: del.shop.name })}</div>
            <label className="form-label">{t("platform.confirm.typeName")}</label>
            <input className="form-control" value={del.typed} onChange={(e) => setDel({ ...del, typed: e.target.value })} placeholder={del.shop.name} autoFocus />
          </>
        )}
      </Modal>

      <Modal open={!!secret} title={t("platform.created.title")} onClose={() => setSecret(null)} onOk={() => setSecret(null)} okLabel={t("common.close")}>
        {secret && (
          <>
            <p>{secret.text}</p>
            <label className="form-label">{t("platform.created.password")}</label>
            <input className="form-control font-monospace" readOnly value={secret.value} onFocus={(e) => e.target.select()} />
            <button
              className="btn btn-sm btn-light mt-2"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(secret.value);
                  toast(t("platform.copied"));
                } catch {
                  toast(t("platform.copyFailed"), "warn");
                }
              }}
            >
              <i className="bx bx-copy me-1" />{t("platform.copy")}
            </button>
          </>
        )}
      </Modal>
    </div>
  );
}
