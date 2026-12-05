"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/Feedback";
import { useT } from "@/i18n/client";
import { checkPayoutStatus } from "@/lib/payouts/actions";

/** For a mobile-money payment still waiting for Selcom's answer. */
export default function CheckStatus({ id }: { id: string }) {
  const t = useT();
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    try {
      const r = await checkPayoutStatus(id);
      if (r.ok) toast(t(r.changed ? "payments.checkedChanged" : "payments.checkedSame"));
      else toast(t(r.error), "warn");
      router.refresh();
    } catch {
      toast(t("payments.err.server"), "error");
    } finally {
      setBusy(false);
    }
  }
  return <button className="btn btn-sm btn-light" disabled={busy} onClick={go}><i className="bx bx-refresh me-1" />{t("payments.check")}</button>;
}
