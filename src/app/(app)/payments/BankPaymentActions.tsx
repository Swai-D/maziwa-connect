"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useConfirm, useToast } from "@/components/ui/Feedback";
import Modal from "@/components/ui/Modal";
import { useT } from "@/i18n/client";
import { decidePaymentInPortal } from "@/lib/bank/actions";
import type { BankAction } from "@/lib/bank/payment-state";

type DialogAction = Extract<BankAction, "reject" | "paid" | "fail">;

export default function BankPaymentActions({ id, number, status }: { id: string; number: string; status: string }) {
  const t = useT();
  const toast = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const [dialog, setDialog] = useState<DialogAction | null>(null);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function run(action: BankAction, detail?: string) {
    setBusy(true);
    setError(undefined);
    try {
      const result = await decidePaymentInPortal(id, action, detail);
      if (!result.ok) {
        const message = t(result.error);
        setError(message);
        toast(message, "warn");
        router.refresh();
        return;
      }
      toast(t(`payments.bankResult.${action}`, { number }));
      setDialog(null);
      setValue("");
      router.refresh();
    } catch {
      const message = t("payments.err.server");
      setError(message);
      toast(message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function approve() {
    if (await confirm(t("payments.confirmApprove", { number }), { ok: t("payments.approve"), icon: "bx-check-circle" })) {
      await run("approve");
    }
  }

  function openDialog(action: DialogAction) {
    setValue("");
    setError(undefined);
    setDialog(action);
  }

  const dialogTitle = dialog ? t(`payments.dialog.${dialog}`, { number }) : "";
  const inputLabel = dialog === "paid" ? t("payments.bankReference") : t("payments.bankReason");

  return (
    <>
      <div className="d-flex gap-2 justify-content-end flex-wrap">
        {status === "PENDING" && (
          <>
            <button className="btn btn-sm btn-success" disabled={busy} onClick={() => void approve()}>
              <i className="bx bx-check me-1" />{t("payments.approve")}
            </button>
            <button className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => openDialog("reject")}>
              {t("payments.reject")}
            </button>
          </>
        )}
        {status === "APPROVED" && (
          <>
            <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => openDialog("paid")}>
              <i className="bx bx-check-double me-1" />{t("payments.markPaid")}
            </button>
            <button className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => openDialog("fail")}>
              {t("payments.markFailed")}
            </button>
          </>
        )}
      </div>
      <Modal
        open={dialog !== null}
        title={dialogTitle}
        okLabel={dialog ? t(`payments.submit.${dialog}`) : undefined}
        busy={busy}
        error={error}
        onClose={() => setDialog(null)}
        onOk={() => {
          if (dialog) void run(dialog, value);
        }}
      >
        <label className="form-label" htmlFor={`bank-decision-${id}`}>{inputLabel}</label>
        {dialog === "paid" ? (
          <input
            id={`bank-decision-${id}`}
            className="form-control"
            value={value}
            maxLength={64}
            autoFocus
            onChange={(event) => setValue(event.target.value)}
          />
        ) : (
          <textarea
            id={`bank-decision-${id}`}
            className="form-control"
            rows={3}
            value={value}
            maxLength={300}
            autoFocus
            onChange={(event) => setValue(event.target.value)}
          />
        )}
      </Modal>
    </>
  );
}
