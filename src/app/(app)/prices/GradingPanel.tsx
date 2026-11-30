"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { GradeBadge } from "@/components/ui/Display";
import { useConfirm, useToast } from "@/components/ui/Feedback";
import Modal from "@/components/ui/Modal";
import { useLocale, useT } from "@/i18n/client";
import type { Key } from "@/i18n";
import { DEFAULT_RULES } from "@/lib/grading/default-rules";
import { optionLabel } from "@/lib/grading/labels";
import { activateGradingProfile, deleteGradingProfile, restoreDefaultGradingProfile, saveGradingProfile } from "@/lib/grading/actions";
import type { GradingProfileRow } from "@/lib/grading/queries";
import {
  BAND_GRADES,
  emptyParam,
  splitOptions,
  toForm,
  toRules,
  type BandForm,
  type BandGrade,
  type ParamForm,
} from "@/lib/grading/form";
import { formatDate } from "@/lib/ui/format";

type Form = { id: string; name: string; effectiveFrom: string; active: boolean; params: ParamForm[] };

const today = () => new Date().toISOString().slice(0, 10);

function fromProfile(profile: GradingProfileRow): Form {
  return {
    id: profile.id,
    name: profile.name,
    effectiveFrom: profile.effectiveFrom.slice(0, 10),
    active: profile.active,
    params: toForm(profile.rules),
  };
}

function newProfile(active: boolean): Form {
  return { id: "", name: "", effectiveFrom: today(), active, params: toForm(DEFAULT_RULES) };
}

function ParamEditor({
  param,
  index,
  canRemove,
  onChange,
  onRemove,
}: {
  param: ParamForm;
  index: number;
  canRemove: boolean;
  onChange: (next: ParamForm) => void;
  onRemove: () => void;
}) {
  const t = useT();
  const options = splitOptions(param.options);
  const set = <K extends keyof ParamForm>(key: K, value: ParamForm[K]) => onChange({ ...param, [key]: value });
  const setBand = (grade: BandGrade, patch: Partial<BandForm>) =>
    onChange({ ...param, bands: { ...param.bands, [grade]: { ...param.bands[grade], ...patch } } });

  return (
    <div className="border rounded p-3 mb-3">
      <div className="d-flex justify-content-between align-items-center mb-2">
        <span className="fw-semibold">{t("grading.paramLabel", { n: index + 1 })}</span>
        <button type="button" className="btn btn-sm btn-light text-danger" disabled={!canRemove} onClick={onRemove}>
          <i className="bx bx-trash me-1" />{t("grading.removeParam")}
        </button>
      </div>

      <div className="row">
        <div className="col-md-4 mb-2">
          <label className="form-label" htmlFor={`p-key-${index}`}>{t("grading.paramKey")}</label>
          <input id={`p-key-${index}`} className="form-control" value={param.key} maxLength={40} onChange={(e) => set("key", e.target.value)} />
          <div className="form-text">{t("grading.paramKeyHint")}</div>
        </div>
        <div className="col-md-3 mb-2">
          <label className="form-label" htmlFor={`p-type-${index}`}>{t("grading.paramType")}</label>
          <select id={`p-type-${index}`} className="form-select" value={param.type} onChange={(e) => set("type", e.target.value as ParamForm["type"])}>
            <option value="number">{t("grading.typeNumber")}</option>
            <option value="choice">{t("grading.typeChoice")}</option>
          </select>
        </div>
        <div className="col-md-5 mb-2 d-flex align-items-end">
          <div className="form-check mb-2">
            <input id={`p-req-${index}`} type="checkbox" className="form-check-input" checked={param.required} onChange={(e) => set("required", e.target.checked)} />
            <label className="form-check-label" htmlFor={`p-req-${index}`}>{t("grading.paramRequired")}</label>
          </div>
        </div>
      </div>

      {param.type === "number" ? (
        <div className="row">
          <div className="col-6 col-md-3 mb-2">
            <label className="form-label" htmlFor={`p-unit-${index}`}>{t("grading.paramUnit")}</label>
            <input id={`p-unit-${index}`} className="form-control" value={param.unit} maxLength={20} onChange={(e) => set("unit", e.target.value)} />
          </div>
          <div className="col-6 col-md-3 mb-2">
            <label className="form-label" htmlFor={`p-rmin-${index}`}>{t("grading.paramRange")} {t("grading.paramMin")}</label>
            <input id={`p-rmin-${index}`} inputMode="decimal" className="form-control" value={param.rangeMin} onChange={(e) => set("rangeMin", e.target.value)} />
          </div>
          <div className="col-6 col-md-3 mb-2">
            <label className="form-label" htmlFor={`p-rmax-${index}`}>{t("grading.paramRange")} {t("grading.paramMax")}</label>
            <input id={`p-rmax-${index}`} inputMode="decimal" className="form-control" value={param.rangeMax} onChange={(e) => set("rangeMax", e.target.value)} />
          </div>
          <div className="col-6 col-md-3 mb-2">
            <label className="form-label" htmlFor={`p-dec-${index}`}>{t("grading.paramDecimals")}</label>
            <input id={`p-dec-${index}`} inputMode="numeric" className="form-control" value={param.decimals} onChange={(e) => set("decimals", e.target.value)} />
          </div>
        </div>
      ) : (
        <div className="mb-2">
          <label className="form-label" htmlFor={`p-options-${index}`}>{t("grading.paramOptions")}</label>
          <input id={`p-options-${index}`} className="form-control" value={param.options} maxLength={300} onChange={(e) => set("options", e.target.value)} />
          <div className="form-text">{t("grading.paramOptionsHint")}</div>
        </div>
      )}

      <div className="mt-2">
        {BAND_GRADES.map((g) => (
          <div key={g} className="row align-items-center g-2 mb-2">
            <div className="col-12 col-md-2"><GradeBadge grade={g} t={t} /></div>
            {param.type === "number" ? (
              <>
                <div className="col-6 col-md-3">
                  <input
                    aria-label={`${t("grading.bandMin")} ${g}`}
                    placeholder={t("grading.bandMin")}
                    inputMode="decimal"
                    className="form-control form-control-sm"
                    value={param.bands[g].min}
                    onChange={(e) => setBand(g, { min: e.target.value })}
                  />
                </div>
                <div className="col-6 col-md-3">
                  <input
                    aria-label={`${t("grading.bandMax")} ${g}`}
                    placeholder={t("grading.bandMax")}
                    inputMode="decimal"
                    className="form-control form-control-sm"
                    value={param.bands[g].max}
                    onChange={(e) => setBand(g, { max: e.target.value })}
                  />
                </div>
              </>
            ) : (
              <div className="col-12 col-md-9">
                {options.length === 0 ? (
                  <span className="text-muted dx-s">{t("grading.paramOptionsHint")}</span>
                ) : (
                  options.map((opt) => {
                    const id = `band-${index}-${g}-${opt.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
                    return (
                      <div key={opt} className="form-check form-check-inline">
                        <input
                          id={id}
                          type="checkbox"
                          className="form-check-input"
                          checked={param.bands[g].allowed.includes(opt)}
                          onChange={(e) =>
                            setBand(g, {
                              allowed: e.target.checked
                                ? [...param.bands[g].allowed, opt]
                                : param.bands[g].allowed.filter((x) => x !== opt),
                            })
                          }
                        />
                        <label className="form-check-label" htmlFor={id}>{optionLabel(t, opt)}</label>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        ))}
        <div className="form-text">{t("grading.bandEmpty")}</div>
      </div>
    </div>
  );
}

export default function GradingPanel({ profiles, canEdit }: { profiles: GradingProfileRow[]; canEdit: boolean }) {
  const t = useT();
  const locale = useLocale();
  const toast = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function run(fn: () => Promise<{ ok: true } | { ok: false; error: Key; detail?: string }>, done: string, after?: () => void) {
    setBusy(true);
    setError(undefined);
    try {
      const res = await fn();
      if (res.ok) {
        toast(done);
        after?.();
        router.refresh();
      } else {
        const message = res.detail ? `${t(res.error)} (${res.detail})` : t(res.error);
        setError(message);
        if (!form) toast(message, "error");
      }
    } catch {
      setError(t("grading.err.server"));
      if (!form) toast(t("grading.err.server"), "error");
    } finally {
      setBusy(false);
    }
  }

  function save() {
    if (!form) return;
    void run(
      () =>
        saveGradingProfile({
          id: form.id || undefined,
          name: form.name,
          effectiveFrom: form.effectiveFrom,
          active: form.active,
          rules: toRules(form.params),
        }),
      t("grading.saved"),
      () => setForm(null),
    );
  }

  async function remove(profile: GradingProfileRow) {
    const yes = await confirm(t("grading.deleteConfirm", { name: profile.name, version: profile.version }), { danger: true, ok: t("grading.delete") });
    if (yes) await run(() => deleteGradingProfile(profile.id), t("grading.deleted"));
  }

  async function restoreDefaults() {
    const yes = await confirm(t("grading.restoreDefaultsConfirm"), { ok: t("grading.restoreDefaults") });
    if (yes) await run(restoreDefaultGradingProfile, t("grading.defaultsRestored"));
  }

  async function useDefaults() {
    if (!form) return;
    if (form.params.length > 0) {
      const yes = await confirm(t("grading.defaultsConfirm"), { ok: t("grading.defaults") });
      if (!yes) return;
    }
    setForm({ ...form, params: toForm(DEFAULT_RULES) });
  }

  const editingActive = !!form?.id && profiles.some((p) => p.id === form.id && p.active);

  return (
    <div className="card dx-card">
      <div className="card-body">
        <div className="d-flex flex-wrap gap-2 justify-content-between align-items-start mb-3">
          <div>
            <h5 className="card-title mb-1">{t("grading.profiles")}</h5>
            <div className="text-muted dx-s">{t("grading.profilesNote")}</div>
          </div>
          {canEdit && (
            <div className="d-flex flex-wrap gap-2">
              <button className="btn btn-light btn-sm" disabled={busy} onClick={() => void restoreDefaults()}>
                <i className="bx bx-reset me-1" />{t("grading.restoreDefaults")}
              </button>
              <button className="btn btn-primary btn-sm" onClick={() => { setError(undefined); setForm(newProfile(profiles.length === 0 || !profiles.some((p) => p.active))); }}>
                <i className="bx bx-plus me-1" />{t("grading.addProfile")}
              </button>
            </div>
          )}
        </div>

        {!canEdit && <div className="alert alert-info py-2 mb-3">{t("grading.editRole")}</div>}

        {profiles.length === 0 ? (
          <div className="text-muted">{t("grading.noProfiles")}</div>
        ) : (
          <div className="table-responsive">
            <table className="table align-middle mb-0">
              <thead>
                <tr>
                  <th>{t("grading.colName")}</th>
                  <th>{t("grading.colVersion")}</th>
                  <th className="d-none d-md-table-cell">{t("grading.colEffective")}</th>
                  <th className="d-none d-lg-table-cell">{t("grading.colUsed")}</th>
                  <th>{t("grading.colStatus")}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {profiles.map((profile) => (
                  <tr key={profile.id}>
                    <td className="fw-semibold">
                      {profile.name}
                      {profile.rules === null && <span className="badge bg-danger-subtle text-danger ms-2">{t("grading.invalidRules")}</span>}
                    </td>
                    <td className="text-muted">v{profile.version}</td>
                    <td className="d-none d-md-table-cell text-muted dx-s">{formatDate(new Date(profile.effectiveFrom), locale)}</td>
                    <td className="d-none d-lg-table-cell text-muted dx-s">{t("grading.usedBy", { count: profile.used })}</td>
                    <td>
                      <span className={`badge bg-${profile.active ? "success" : "secondary"}-subtle text-${profile.active ? "success" : "secondary"}`}>
                        {profile.active ? t("grading.active") : t("grading.inactive")}
                      </span>
                    </td>
                    <td className="text-end">
                      {canEdit && (
                        <div className="d-flex gap-2 justify-content-end flex-wrap">
                          <button className="btn btn-sm btn-light" disabled={busy} onClick={() => { setError(undefined); setForm(fromProfile(profile)); }}>
                            {t("grading.edit")}
                          </button>
                          {!profile.active && (
                            <>
                              <button className="btn btn-sm btn-light" disabled={busy} onClick={() => void run(() => activateGradingProfile(profile.id), t("grading.activated"))}>
                                {t("grading.activate")}
                              </button>
                              <button
                                className="btn btn-sm btn-light text-danger"
                                disabled={busy || profile.used > 0}
                                title={profile.used > 0 ? t("grading.err.inUse") : undefined}
                                onClick={() => void remove(profile)}
                              >
                                {t("grading.delete")}
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={!!form}
        title={form?.id ? t("grading.editProfile") : t("grading.newProfile")}
        onClose={() => setForm(null)}
        onOk={save}
        busy={busy}
        error={error}
        size="xl"
      >
        {form && (
          <>
            <div className="row">
              <div className="col-md-8 mb-3">
                <label className="form-label" htmlFor="gp-name">{t("grading.fName")}</label>
                <input id="gp-name" className="form-control" value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="col-md-4 mb-3">
                <label className="form-label" htmlFor="gp-date">{t("grading.fEffective")}</label>
                <input id="gp-date" type="date" className="form-control" value={form.effectiveFrom} onChange={(e) => setForm({ ...form, effectiveFrom: e.target.value })} />
              </div>
            </div>

            {editingActive ? (
              <div className="alert alert-info py-2">{t("grading.fActiveNote")}</div>
            ) : (
              <div className="form-check mb-3">
                <input id="gp-active" type="checkbox" className="form-check-input" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
                <label className="form-check-label" htmlFor="gp-active">{t("grading.fActive")}</label>
              </div>
            )}

            <div className="d-flex flex-wrap gap-2 justify-content-between align-items-center mb-2">
              <h6 className="mb-0">{t("grading.rulesTitle")}</h6>
              <button type="button" className="btn btn-sm btn-light" onClick={() => void useDefaults()}>
                <i className="bx bx-reset me-1" />{t("grading.defaults")}
              </button>
            </div>
            <div className="text-muted dx-s mb-3">{t("grading.rulesHint")}</div>

            {form.params.map((param, index) => (
              <ParamEditor
                key={index}
                param={param}
                index={index}
                canRemove={form.params.length > 1}
                onChange={(next) => setForm({ ...form, params: form.params.map((p, i) => (i === index ? next : p)) })}
                onRemove={() => setForm({ ...form, params: form.params.filter((_, i) => i !== index) })}
              />
            ))}

            <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setForm({ ...form, params: [...form.params, emptyParam()] })}>
              <i className="bx bx-plus me-1" />{t("grading.addParam")}
            </button>
          </>
        )}
      </Modal>
    </div>
  );
}
