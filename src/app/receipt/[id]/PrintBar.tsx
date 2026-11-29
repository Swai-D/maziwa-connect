"use client";

import Link from "next/link";
import { useT } from "@/i18n/client";
import { recordReceiptPrint } from "@/lib/receipts/actions";

export default function PrintBar({ id, deliveryId, paper, printCount }: { id: string; deliveryId: string; paper: string; printCount: number }) {
  const t = useT();
  const opts = [
    { v: "a4", l: t("receipt.formatA4") },
    { v: "80", l: t("receipt.format80") },
    { v: "58", l: t("receipt.format58") },
  ];
  return (
    <div className="no-print d-flex flex-wrap gap-2 align-items-center justify-content-center py-3 bg-light border-bottom">
      <Link href={`/deliveries/${deliveryId}`} className="btn btn-light btn-sm">{t("receipt.back")}</Link>
      <span className="text-muted dx-s">{t("receipt.format")}:</span>
      {opts.map((o) => (
        <Link key={o.v} href={`/receipt/${id}?paper=${o.v}`} className={`btn btn-sm ${paper === o.v ? "btn-primary" : "btn-outline-primary"}`}>{o.l}</Link>
      ))}
      <button
        className="btn btn-success btn-sm"
        onClick={async () => {
          await recordReceiptPrint(id);
          window.print();
        }}
      >
        <i className="bx bx-printer me-1" />{t("receipt.printNow")}
      </button>
      {paper !== "a4" && (
        <a className="btn btn-outline-secondary btn-sm" href={`/api/receipts/${id}/escpos?width=${paper}`}>{t("receipt.escpos")}</a>
      )}
      {printCount > 0 && <span className="text-muted dx-s">{t("receipt.printCount", { n: printCount })}</span>}
    </div>
  );
}
