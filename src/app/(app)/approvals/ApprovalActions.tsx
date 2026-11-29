"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useConfirm, useToast } from "@/components/ui/Feedback";
import Modal from "@/components/ui/Modal";
import { useLocale, useT } from "@/i18n/client";
import { applyPrice, approveDelivery, rejectDelivery } from "@/lib/deliveries/approvals";
import { formatTzs } from "@/lib/ui/format";

/** Buttons for one delivery. mode "decide": approve or reject. mode "price": apply today's price. */
export default function ApprovalActions({ id, number, total, own, mode }: { id: string; number: string; total: number | null; own: boolean; mode: "decide" | "price" }) {
  const t = useT();
  const locale = useLocale();
  const toast = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();

  async function run(fn: () => Promise<{ ok: true; hold?: string } | { ok: false; error: Parameters<typeof t>[0] }>, done: string) {
    setBusy(true);
    setError(undefined);
    try {
      const res = await fn();
      if (res.ok) {
        // Approved but not yet with the bank: say why, in words the manager can act on.
        if (res.hold) toast(t("approvals.approvedHeld", { number, why: t(`approvals.hold.${res.hold}` as Parameters<typeof t>[0]) }), "warn", 9000);
        else toast(done);
        setRejecting(false);
        setReason("");
      } else {
        // Also covers "already decided by someone else": say so and show the fresh list.
        toast(t(res.error), "warn");
        setError(t(res.error));
      }
      router.refresh();
    } catch {
      toast(t("approvals.err.server"), "error");
    } finally {
      setBusy(false);
    }
  }

  async function approve() {
    const ok = await confirm(t("approvals.confirmApprove", { number, amount: total === null ? "—" : formatTzs(total, locale) }), { ok: t("approvals.confirmOk"), icon: "bx-check-circle" });
    if (ok) await run(() => approveDelivery(id), t("approvals.approved", { number }));
  }

  if (mode === "price") {
    return (
      <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => run(() => applyPrice(id), t("approvals.priced", { number }))}>
        {t("approvals.applyPrice")}
      </button>
    );
  }

  return (
    <>
      <div className="d-flex gap-2 justify-content-end flex-wrap">
        <button className="btn btn-sm btn-success" disabled={busy || own} title={own ? t("approvals.ownTitle") : undefined} onClick={approve}>
          <i className="bx bx-check me-1" />
          {t("approvals.approve")}
        </button>
        <button className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => setRejecting(true)}>
          <i className="bx bx-x me-1" />
          {t("approvals.reject")}
        </button>
      </div>
      <Modal
        open={rejecting}
        title={t("approvals.rejectTitle", { number })}
        okLabel={t("approvals.rejectOk")}
        busy={busy}
        error={error}
        onClose={() => setRejecting(false)}
        onOk={() => run(() => rejectDelivery(id, reason), t("approvals.rejected", { number }))}
      >
        <label className="form-label" htmlFor={`rj-${id}`}>{t("approvals.rejectReason")}</label>
        <textarea id={`rj-${id}`} className="form-control" rows={3} maxLength={300} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} />
        <div className="form-text">{t("approvals.rejectHint")}</div>
      </Modal>
    </>
  );
}
