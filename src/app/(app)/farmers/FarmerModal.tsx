"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/Feedback";
import Modal from "@/components/ui/Modal";
import { LOCALES, LOCALE_NAMES, type Locale } from "@/i18n";
import { useT } from "@/i18n/client";
import { saveFarmer } from "@/lib/farmers/actions";
import type { FieldErrors } from "@/lib/farmers/schema";

export type FarmerFormData = {
  id: string;
  fullName: string;
  phone: string; // 255XXXXXXXXX
  locale: Locale;
  payoutChannel: "MOBILE_MONEY" | "BANK_ACCOUNT";
  payoutHint: string | null;
  consent: boolean;
  creditConsent: boolean;
  insuranceConsent: boolean;
  analysisConsent: boolean;
};

/** A button that opens the add form, or the edit form when `farmer` is given. */
export default function FarmerModal({ farmer }: { farmer?: FarmerFormData }) {
  const t = useT();
  const toast = useToast();
  const router = useRouter();
  const editing = Boolean(farmer);

  const blank = {
    fullName: farmer?.fullName ?? "",
    phone: farmer ? `0${farmer.phone.slice(3)}` : "",
    locale: (farmer?.locale ?? "sw") as Locale,
    payoutChannel: farmer?.payoutChannel ?? ("MOBILE_MONEY" as const),
    payoutAccount: "",
    consent: farmer?.consent ?? false,
    creditConsent: farmer?.creditConsent ?? false,
    insuranceConsent: farmer?.insuranceConsent ?? false,
    analysisConsent: farmer?.analysisConsent ?? false,
  };
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [fields, setFields] = useState<FieldErrors>({});
  const [error, setError] = useState<string>();

  const set = <K extends keyof typeof blank>(k: K, v: (typeof blank)[K]) => setForm((f) => ({ ...f, [k]: v }));

  function openIt() {
    setForm(blank);
    setFields({});
    setError(undefined);
    setOpen(true);
  }

  async function submit() {
    setBusy(true);
    setError(undefined);
    try {
      const res = await saveFarmer({ ...form, id: farmer?.id, payoutAccount: form.payoutAccount || null });
      if (res.ok) {
        toast(res.created ? t("farmers.created", { code: res.code }) : t("farmers.saved"));
        setOpen(false);
        router.refresh();
      } else {
        setFields(res.fields ?? {});
        if (res.error) setError(t(res.error));
      }
    } catch {
      setError(t("farmers.err.server"));
    } finally {
      setBusy(false);
    }
  }

  const invalid = (k: keyof FieldErrors) => (fields[k] ? " is-invalid" : "");
  const msg = (k: keyof FieldErrors) => fields[k] && <div className="invalid-feedback d-block">{t(fields[k]!)}</div>;

  return (
    <>
      <button type="button" className={editing ? "btn btn-light" : "btn btn-primary"} onClick={openIt}>
        <i className={`bx ${editing ? "bx-edit" : "bx-plus"} me-1`} />
        {editing ? t("farmers.edit") : t("farmers.add")}
      </button>
      <Modal open={open} title={editing ? t("farmers.editTitle") : t("farmers.addTitle")} onClose={() => setOpen(false)} onOk={submit} busy={busy} error={error}>
        <div className="mb-3">
          <label className="form-label" htmlFor="fm-name">{t("farmers.field.fullName")}</label>
          <input id="fm-name" className={`form-control${invalid("fullName")}`} value={form.fullName} maxLength={120} autoFocus onChange={(e) => set("fullName", e.target.value)} />
          {msg("fullName")}
        </div>
        <div className="mb-3">
          <label className="form-label" htmlFor="fm-phone">{t("farmers.field.phone")}</label>
          <input id="fm-phone" type="tel" inputMode="tel" className={`form-control${invalid("phone")}`} value={form.phone} onChange={(e) => set("phone", e.target.value)} />
          {msg("phone") || <div className="form-text">{t("farmers.phoneHint")}</div>}
        </div>
        <div className="row">
          <div className="col-sm-6 mb-3">
            <label className="form-label" htmlFor="fm-lang">{t("farmers.field.locale")}</label>
            <select id="fm-lang" className="form-select" value={form.locale} onChange={(e) => set("locale", e.target.value as Locale)}>
              {LOCALES.map((l) => (
                <option key={l} value={l}>{LOCALE_NAMES[l]}</option>
              ))}
            </select>
          </div>
          <div className="col-sm-6 mb-3">
            <label className="form-label" htmlFor="fm-channel">{t("farmers.field.payoutChannel")}</label>
            <select id="fm-channel" className="form-select" value={form.payoutChannel} onChange={(e) => set("payoutChannel", e.target.value as typeof form.payoutChannel)}>
              <option value="MOBILE_MONEY">{t("farmers.channelMobile")}</option>
              <option value="BANK_ACCOUNT">{t("farmers.channelBank")}</option>
            </select>
          </div>
        </div>
        <div className="mb-3">
          <label className="form-label" htmlFor="fm-account">{t("farmers.field.payoutAccount")}</label>
          <input id="fm-account" inputMode="numeric" autoComplete="off" className={`form-control${invalid("payoutAccount")}`} value={form.payoutAccount} onChange={(e) => set("payoutAccount", e.target.value)} placeholder={farmer?.payoutHint ?? ""} />
          {msg("payoutAccount") || <div className="form-text">{farmer?.payoutHint ? t("farmers.keepHint", { hint: farmer.payoutHint }) : t("farmers.accountHint")}</div>}
        </div>
        <div className="form-check">
          <input id="fm-consent" type="checkbox" className="form-check-input" checked={form.consent} onChange={(e) => set("consent", e.target.checked)} />
          <label className="form-check-label" htmlFor="fm-consent">{t("farmers.consentLabel")}</label>
        </div>
        <div className="form-check mt-2">
          <input id="fm-credit-consent" type="checkbox" className="form-check-input" checked={form.creditConsent} onChange={(e) => set("creditConsent", e.target.checked)} />
          <label className="form-check-label" htmlFor="fm-credit-consent">{t("farmers.creditConsentLabel")}</label>
        </div>
        <div className="form-check mt-2">
          <input id="fm-insurance-consent" type="checkbox" className="form-check-input" checked={form.insuranceConsent} onChange={(e) => set("insuranceConsent", e.target.checked)} />
          <label className="form-check-label" htmlFor="fm-insurance-consent">{t("farmers.insuranceConsentLabel")}</label>
        </div>
        <div className="form-check mt-2">
          <input id="fm-analysis-consent" type="checkbox" className="form-check-input" checked={form.analysisConsent} onChange={(e) => set("analysisConsent", e.target.checked)} />
          <label className="form-check-label" htmlFor="fm-analysis-consent">{t("farmers.analysisConsentLabel")}</label>
        </div>
      </Modal>
    </>
  );
}
