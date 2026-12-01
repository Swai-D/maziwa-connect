"use client";

import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { saveAlertPhones, sendMilkWarnings } from "@/lib/ai/actions";

export default function AlertBox({ phones, canEdit, canSend, hasWarnings }: { phones: string; canEdit: boolean; canSend: boolean; hasWarnings: boolean }) {
  const t = useT();
  const [text, setText] = useState(phones);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string; sent?: number }>, okText: (sent?: number) => string) =>
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? { ok: true, text: okText(r.sent) } : { ok: false, text: t(r.error as never) });
    });
  return (
    <div className="border rounded p-3 mb-3">
      <h6 className="mb-1">{t("models.alert.title")}</h6>
      <p className="text-muted small mb-2">{t("models.alert.help")}</p>
      {canEdit && (
        <div className="mb-2">
          <textarea className="form-control" rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="0712 345 678, 0655 000 111" aria-label={t("models.alert.title")} />
          <button type="button" className="btn btn-outline-primary btn-sm mt-2" disabled={pending} onClick={() => run(() => saveAlertPhones(text), () => t("models.alert.saved"))}>
            {t("models.alert.save")}
          </button>
        </div>
      )}
      {canSend && (
        <button type="button" className="btn btn-primary btn-sm" disabled={pending || !hasWarnings} onClick={() => run(() => sendMilkWarnings(), (n) => t("models.alert.sent", { n: n ?? 0 }))}>
          <i className="bx bx-message-square-dots me-1" aria-hidden />
          {t("models.alert.send")}
        </button>
      )}
      {msg && <div className={`small mt-2 text-${msg.ok ? "success" : "danger"}`} role="status">{msg.text}</div>}
    </div>
  );
}
