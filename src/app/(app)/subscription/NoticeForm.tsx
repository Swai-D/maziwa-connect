"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/Feedback";
import { useT } from "@/i18n/client";
import type { Key } from "@/i18n";
import { METHODS } from "@/lib/platform/billing";
import { sendPaymentNotice } from "@/lib/platform/notice-actions";

const EMPTY = { method: "MOBILE_MONEY", reference: "", amount: "", message: "" };

export default function NoticeForm() {
  const t = useT();
  const toast = useToast();
  const router = useRouter();
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function send() {
    setBusy(true);
    setError(undefined);
    try {
      const r = await sendPaymentNotice(f);
      if (r.ok) {
        setF(EMPTY);
        toast(t("subscription.noticeSent"));
        router.refresh();
      } else {
        setError(t(r.error));
      }
    } catch {
      setError(t("subscription.err.server"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="row g-3">
      <div className="col-md-4">
        <label className="form-label">{t("subscription.noticeMethod")}</label>
        <select className="form-select" value={f.method} onChange={set("method")}>{METHODS.map((m) => <option key={m} value={m}>{t(`platform.method.${m}` as Key)}</option>)}</select>
      </div>
      <div className="col-md-4"><label className="form-label">{t("subscription.noticeReference")}</label><input className="form-control" value={f.reference} maxLength={100} onChange={set("reference")} /></div>
      <div className="col-md-4"><label className="form-label">{t("subscription.noticeAmount")}</label><input className="form-control" inputMode="numeric" value={f.amount} onChange={set("amount")} /></div>
      <div className="col-12"><label className="form-label">{t("subscription.noticeMessage")}</label><textarea className="form-control" rows={2} maxLength={500} value={f.message} onChange={set("message")} /></div>
      {error && <div className="col-12"><div className="alert alert-danger py-2 mb-0">{error}</div></div>}
      <div className="col-12"><button className="btn btn-primary" disabled={busy} onClick={send}>{t("subscription.noticeSend")}</button></div>
    </div>
  );
}
