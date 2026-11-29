"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/Feedback";
import { useT } from "@/i18n/client";
import { resendSms } from "@/lib/sms/actions";

export default function SmsActions({ id }: { id: string }) {
  const t = useT();
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    try {
      const r = await resendSms(id);
      toast(r.ok ? t("sms.resent") : t(r.error), r.ok ? "success" : "warn");
      router.refresh();
    } catch {
      toast(t("sms.err.server"), "error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <button className="btn btn-sm btn-light" disabled={busy} onClick={go}>
      {t("sms.resend")}
    </button>
  );
}
