"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/Feedback";
import { useT } from "@/i18n/client";
import { issueReceipt } from "@/lib/receipts/actions";
import type { ReceiptKind } from "@/lib/receipts/core";
import type { ReceiptSummary } from "@/lib/receipts/queries";

export default function ReceiptsCard({ deliveryId, receipts, allowed }: { deliveryId: string; receipts: ReceiptSummary[]; allowed: Record<ReceiptKind, boolean> }) {
  const t = useT();
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState<ReceiptKind | null>(null);

  async function issue(kind: ReceiptKind) {
    setBusy(kind);
    try {
      const r = await issueReceipt(deliveryId, kind);
      if (r.ok) router.push(`/receipt/${r.id}`);
      else toast(t(r.error), "warn");
    } catch {
      toast(t("receipt.err.server"), "error");
    } finally {
      setBusy(null);
    }
  }

  const kinds: ReceiptKind[] = ["DELIVERY", "PAYMENT"];
  return (
    <div className="card dx-card mb-0">
      <div className="card-body">
        <h5 className="card-title mb-1">{t("receipt.cardTitle")}</h5>
        <div className="text-muted dx-s mb-3">{t("receipt.cardText")}</div>
        <div className="d-flex flex-wrap gap-3">
          {kinds.map((k) => {
            const have = receipts.find((r) => r.kind === k);
            return (
              <div key={k} className="border rounded p-3" style={{ minWidth: 220 }}>
                <div className="fw-semibold mb-2">{t(k === "PAYMENT" ? "receipt.title.PAYMENT" : "receipt.title.DELIVERY")}</div>
                {have ? (
                  <Link className="btn btn-sm btn-outline-primary" href={`/receipt/${have.id}`}>
                    <i className="bx bx-receipt me-1" />{t("receipt.open", { number: have.number })}
                  </Link>
                ) : (
                  <button className="btn btn-sm btn-primary" disabled={!allowed[k] || busy !== null} onClick={() => issue(k)}>
                    {busy === k ? t("common.pleaseWait") : t("receipt.issue")}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
