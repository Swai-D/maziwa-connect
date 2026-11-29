"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/Feedback";
import { useT } from "@/i18n/client";
import { retryFailedPayment, sendToBank } from "@/lib/deliveries/approvals";

/** "Send to bank" for an approved delivery that is waiting, or "Retry" for a failed payment. */
export default function PaymentActions({ id, number, kind }: { id: string; number: string; kind: "send" | "retry" }) {
  const t = useT();
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function go() {
    setBusy(true);
    try {
      const res = await (kind === "send" ? sendToBank(id) : retryFailedPayment(id));
      if (res.ok) toast(t(kind === "send" ? "payments.sent" : "payments.retried", { number }));
      else toast(t(res.error), "warn");
      router.refresh();
    } catch {
      toast(t("approvals.err.server"), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button className="btn btn-sm btn-primary" disabled={busy} onClick={go}>
      {kind === "send" ? t("payments.send") : t("payments.retry")}
    </button>
  );
}
