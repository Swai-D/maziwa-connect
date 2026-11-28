"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Avatar, GradeBadge } from "@/components/ui/Display";
import { useLocale, useT } from "@/i18n/client";
import type { Key } from "@/i18n";
import { gradeMilk, parseReadings, type GradingRules, type ReadingError } from "@/lib/grading/engine";
import { optionLabel, paramLabel } from "@/lib/grading/labels";
import { priceDelivery } from "@/lib/pricing";
import { formatPhone } from "@/lib/phone";
import { formatTzs, formatLitres } from "@/lib/ui/format";
import { recordDelivery, searchFarmers, type FarmerHit, type RecordResult } from "@/lib/deliveries/actions";
import type { Prices } from "@/lib/deliveries/queries";

type Step = 1 | 2 | 3;

/** Three steps: farmer, milk and tests, review. The grade shown on the review step is a PREVIEW made
 *  with the same pure engine as the server; the server recalculates everything when you save. */
export default function NewDeliveryWizard({ rules, prices }: { rules: GradingRules; prices: Prices }) {
  const t = useT();
  const locale = useLocale();
  const [step, setStep] = useState<Step>(1);
  const [farmer, setFarmer] = useState<FarmerHit | null>(null);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<FarmerHit[]>([]);
  const [searched, setSearched] = useState(false);
  const [litres, setLitres] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<{ litres?: Key; readings?: Record<string, ReadingError> }>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [done, setDone] = useState<Extract<RecordResult, { ok: true }> | null>(null);
  const latest = useRef(0);

  // Farmer search, a little after typing stops. Only the newest answer is used.
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setHits([]);
      setSearched(false);
      return;
    }
    const id = ++latest.current;
    const timer = setTimeout(async () => {
      const found = await searchFarmers(term).catch(() => []);
      if (id === latest.current) {
        setHits(found);
        setSearched(true);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [q]);

  const litresOk = /^\d+([.,]\d{1,2})?$/.test(litres.trim()) && Number(litres.replace(",", ".")) > 0 && Number(litres.replace(",", ".")) <= 10000;
  const parsed = useMemo(() => parseReadings(rules, values), [rules, values]);
  const preview = useMemo(() => {
    if (!parsed.ok || !litresOk) return null;
    const result = gradeMilk(rules, parsed.readings);
    const price = result.accepted ? prices[result.grade as keyof Prices] : null;
    const n = Number(litres.replace(",", "."));
    return { result, price, total: price === null ? null : priceDelivery(n, price) };
  }, [parsed, litresOk, rules, prices, litres]);

  function toReview() {
    const e: typeof errors = {};
    if (!litresOk) e.litres = "delivery.err.litres";
    if (!parsed.ok) e.readings = parsed.errors;
    setErrors(e);
    if (!e.litres && !e.readings) setStep(3);
  }

  async function save() {
    if (!farmer) return;
    setBusy(true);
    setFailure(undefined);
    try {
      const res = await recordDelivery({ farmerId: farmer.id, litres, readings: values });
      if (res.ok) setDone(res);
      else if (res.litres || res.readings) {
        setErrors({ litres: res.litres, readings: res.readings });
        setStep(2);
      } else setFailure(t(res.error ?? "delivery.err.server"));
    } catch {
      setFailure(t("delivery.err.server"));
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setStep(1);
    setFarmer(null);
    setQ("");
    setLitres("");
    setValues({});
    setErrors({});
    setDone(null);
    setFailure(undefined);
  }

  if (done) {
    const icon = done.status === "REJECTED" ? "bx-x-circle text-danger" : done.status === "GRADED" ? "bx-time-five text-warning" : "bx-check-circle text-success";
    return (
      <div className="card dx-card">
        <div className="card-body text-center py-5">
          <i className={`bx ${icon}`} style={{ fontSize: 56 }} />
          <h4 className="mt-2">{t("delivery.savedTitle", { number: done.number })}</h4>
          <div className="mb-2"><GradeBadge grade={done.grade} t={t} /></div>
          {done.total !== null && <div className="fs-4 fw-semibold">{formatTzs(done.total, locale)}</div>}
          <p className="text-muted">
            {done.status === "PENDING_APPROVAL" ? t("delivery.savedPending") : done.status === "GRADED" ? t("delivery.savedGraded") : t("delivery.savedRejected")}
          </p>
          <div className="d-flex gap-2 justify-content-center">
            <button className="btn btn-primary" onClick={reset}>{t("delivery.another")}</button>
            <Link className="btn btn-light" href={`/deliveries/${done.id}`}>{t("delivery.view")}</Link>
          </div>
        </div>
      </div>
    );
  }

  const steps: [Step, string][] = [[1, t("delivery.step1")], [2, t("delivery.step2")], [3, t("delivery.step3")]];

  return (
    <div className="card dx-card">
      <div className="card-body">
        <div className="d-flex gap-3 mb-4 flex-wrap" aria-label="steps">
          {steps.map(([n, label]) => (
            <div key={n} className={`d-flex align-items-center gap-2 ${step === n ? "fw-semibold" : "text-muted"}`}>
              <span className={`badge rounded-pill ${step >= n ? "bg-primary" : "bg-secondary-subtle text-secondary"}`}>{n}</span>
              {label}
            </div>
          ))}
        </div>

        {step === 1 && (
          <>
            <p className="text-muted">{t("delivery.pickFarmer")}</p>
            {farmer ? (
              <div className="d-flex align-items-center gap-3 p-3 border rounded mb-3">
                <Avatar name={farmer.fullName} large />
                <div className="flex-grow-1">
                  <div className="fw-semibold">{farmer.fullName}</div>
                  <div className="text-muted dx-s">{farmer.code} · {formatPhone(farmer.phone)}</div>
                </div>
                <button className="btn btn-light btn-sm" onClick={() => setFarmer(null)}>{t("delivery.change")}</button>
              </div>
            ) : (
              <>
                <div className="tp-search mb-2">
                  <i className="bx bx-search" />
                  <input type="search" className="form-control" autoFocus value={q} placeholder={t("delivery.searchFarmer")} onChange={(e) => setQ(e.target.value)} />
                </div>
                {hits.map((h) => (
                  <button key={h.id} type="button" className="dx-row w-100 text-start border-0 bg-transparent" onClick={() => setFarmer(h)}>
                    <div className="dx-main">
                      <div className="fw-semibold">{h.fullName}</div>
                      <div className="text-muted dx-s">{h.code} · {formatPhone(h.phone)}</div>
                    </div>
                  </button>
                ))}
                {searched && hits.length === 0 && <div className="text-muted">{t("delivery.noFarmerFound")}</div>}
              </>
            )}
            <div className="mt-3 text-end">
              <button className="btn btn-primary" disabled={!farmer} onClick={() => setStep(2)}>{t("delivery.next")}</button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="mb-3" style={{ maxWidth: 320 }}>
              <label className="form-label" htmlFor="dl-litres">{t("delivery.litres")}</label>
              <input id="dl-litres" inputMode="decimal" autoFocus className={`form-control${errors.litres ? " is-invalid" : ""}`} value={litres} onChange={(e) => setLitres(e.target.value)} />
              {errors.litres ? <div className="invalid-feedback d-block">{t(errors.litres)}</div> : <div className="form-text">{t("delivery.litresHint")}</div>}
            </div>
            <h6 className="mt-4">{t("delivery.tests")}</h6>
            <div className="row">
              {rules.parameters.map((p) => {
                const err = errors.readings?.[p.key];
                return (
                  <div key={p.key} className="col-sm-6 col-lg-4 mb-3">
                    <label className="form-label" htmlFor={`dl-${p.key}`}>
                      {paramLabel(t, p.key)}
                      {p.required && <span className="text-danger"> *</span>}
                    </label>
                    {p.type === "number" ? (
                      <div className="input-group">
                        <input id={`dl-${p.key}`} inputMode="decimal" className={`form-control${err ? " is-invalid" : ""}`} value={values[p.key] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [p.key]: e.target.value }))} />
                        {p.unit && <span className="input-group-text">{p.unit}</span>}
                      </div>
                    ) : (
                      <select id={`dl-${p.key}`} className={`form-select${err ? " is-invalid" : ""}`} value={values[p.key] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [p.key]: e.target.value }))}>
                        <option value="">{t("grading.choose")}</option>
                        {p.options.map((o) => (
                          <option key={o} value={o}>{optionLabel(t, o)}</option>
                        ))}
                      </select>
                    )}
                    {err && <div className="invalid-feedback d-block">{t(`grading.err.${err}` as Key)}</div>}
                  </div>
                );
              })}
            </div>
            <div className="d-flex justify-content-between">
              <button className="btn btn-light" onClick={() => setStep(1)}>{t("delivery.back")}</button>
              <button className="btn btn-primary" onClick={toReview}>{t("delivery.next")}</button>
            </div>
          </>
        )}

        {step === 3 && farmer && preview && (
          <>
            <div className="row g-3 mb-3">
              <div className="col-md-6">
                <div className="text-muted dx-s">{t("delivery.step1")}</div>
                <div className="fw-semibold">{farmer.fullName} <span className="text-muted fw-normal">· {farmer.code}</span></div>
                <div className="text-muted dx-s mt-2">{t("delivery.litres")}</div>
                <div className="fw-semibold">{formatLitres(Number(litres.replace(",", ".")), locale)} {t("dashboard.litresUnit")}</div>
              </div>
              <div className="col-md-6">
                <div className="text-muted dx-s">{t("delivery.gradeIs")}</div>
                <div className="mb-1"><GradeBadge grade={preview.result.grade} t={t} /></div>
                <div className="text-muted dx-s">
                  {t("grading.limitedBy", { tests: preview.result.limiting.map((k) => paramLabel(t, k)).join(", ") })}
                </div>
                {preview.price !== null && preview.total !== null && (
                  <div className="mt-2">
                    <div className="text-muted dx-s">{t("delivery.pricePerLitre")}: {formatTzs(preview.price, locale)}</div>
                    <div className="fs-4 fw-semibold">{t("delivery.total")}: {formatTzs(preview.total, locale)}</div>
                  </div>
                )}
              </div>
            </div>
            {!preview.result.accepted ? (
              <div className="alert alert-danger">{t("delivery.notAcceptedWarn")}</div>
            ) : preview.price === null ? (
              <div className="alert alert-warning">{t("delivery.noPriceWarn", { grade: t("grade.label", { n: preview.result.grade.replace("GRADE_", "") }) })}</div>
            ) : null}
            <p className="text-muted dx-s">{t("delivery.reviewNote")}</p>
            {failure && <div className="text-danger mb-2" role="alert">{failure}</div>}
            <div className="d-flex justify-content-between">
              <button className="btn btn-light" disabled={busy} onClick={() => setStep(2)}>{t("delivery.back")}</button>
              <button className="btn btn-primary" disabled={busy} onClick={save}>{busy ? t("delivery.saving") : t("delivery.save")}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
