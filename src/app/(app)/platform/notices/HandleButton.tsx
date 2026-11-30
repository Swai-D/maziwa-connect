"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/Feedback";
import { useT } from "@/i18n/client";
import { handleNotice } from "@/lib/platform/actions";

export default function HandleButton({ id }: { id: string }) {
  const t = useT();
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="btn btn-sm btn-outline-success"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const r = await handleNotice(id);
          if (r.ok) router.refresh();
          else toast(t(r.error), "warn");
        } catch {
          toast(t("platform.err.server"), "error");
        } finally {
          setBusy(false);
        }
      }}
    >
      {t("platform.noticesPage.handle")}
    </button>
  );
}
