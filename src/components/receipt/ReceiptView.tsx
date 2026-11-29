import { createT, type Locale } from "@/i18n";
import { optionLabel, paramLabel } from "@/lib/grading/labels";
import type { ReceiptData } from "@/lib/receipts/core";
import { GRADE_TONES, gradeLabel } from "@/lib/ui/status";

export type Paper = "a4" | "80" | "58";
const money = (n: number) => `TZS ${Math.round(n).toLocaleString("en-US")}`;
const day = (iso: string) => iso.slice(0, 10);

/** The receipt as printed: what was frozen when it was issued, in the farmer's language. Used by the print page
 *  and the public check page, so both show exactly the same thing. */
export default function ReceiptView({ data, code, locale, qr, paper = "a4" }: { data: ReceiptData; code: string; locale: Locale; qr: string; paper?: Paper }) {
  const t = createT(locale);
  const small = paper !== "a4";
  const row = (label: string, value: string, strong = false) => (
    <div className={`d-flex justify-content-between gap-3 py-1 ${small ? "" : "border-bottom"}`}>
      <span className="text-muted">{label}</span>
      <span className={`text-end ${strong ? "fw-bold" : "fw-medium"}`}>{value}</span>
    </div>
  );
  return (
    <div className={`rc rc-${paper}`}>
      <div className="text-center mb-3">
        <div className="fw-bold fs-5">{data.organization}</div>
        <div className="text-muted">{data.center}</div>
        <div className="fw-semibold mt-2">{t(data.kind === "PAYMENT" ? "receipt.title.PAYMENT" : "receipt.title.DELIVERY")}</div>
        <div className="text-muted dx-s">{t("receipt.receiptNo")} {data.number} · {day(data.issuedAt)}</div>
      </div>
      {row(t("receipt.order"), data.delivery.number, true)}
      {row(t("receipt.farmer"), data.farmer.name)}
      {row(t("receipt.farmerCode"), data.farmer.code)}
      {row(t("receipt.receivedOn"), day(data.delivery.receivedAt))}
      {row(t("receipt.litres"), String(data.delivery.litres))}
      {row(t("receipt.grade"), gradeLabel(data.delivery.grade, t))}
      {data.delivery.readings.length > 0 && (
        <div className="my-2">
          <div className="fw-semibold dx-s text-uppercase text-muted">{t("receipt.tests")}</div>
          {data.delivery.readings.map((r) => (
            <div key={r.key} className="d-flex justify-content-between gap-3 dx-s">
              <span>{paramLabel(t, r.key)}</span>
              <span>{typeof r.value === "string" ? optionLabel(t, r.value) : `${r.value}${r.unit ? ` ${r.unit}` : ""}`}</span>
            </div>
          ))}
        </div>
      )}
      {data.delivery.pricePerLitre !== null && row(t("receipt.pricePerLitre"), money(data.delivery.pricePerLitre))}
      {row(t("receipt.total"), data.delivery.total === null ? t("receipt.notPriced") : money(data.delivery.total), true)}
      {data.payment && row(t("receipt.bankRef"), data.payment.reference)}
      {data.payment && row(t("receipt.paidOn"), day(data.payment.paidAt))}
      <div className="text-center mt-3">
        <div className="rc-qr mx-auto" dangerouslySetInnerHTML={{ __html: qr }} />
        <div className="dx-s text-muted mt-1">{t("receipt.scanToVerify")}</div>
        <div className="font-monospace fw-semibold">{code}</div>
        <div className="mt-2">{t("receipt.thanks")}</div>
      </div>
      <style>{`
        .rc{background:#fff;color:#000;margin:0 auto;padding:16px}
        .rc-a4{max-width:720px}
        .rc-80{max-width:302px;font-size:12px}
        .rc-58{max-width:219px;font-size:11px}
        .rc-qr{width:120px;height:120px}
        .rc-qr svg{width:100%;height:100%}
        .rc-58 .rc-qr{width:96px;height:96px}
        @media print{
          body{background:#fff!important}
          .no-print{display:none!important}
          .rc{padding:0}
          @page{margin:${small ? "2mm" : "15mm"}${paper === "80" ? ";size:80mm auto" : paper === "58" ? ";size:58mm auto" : ""}}
        }
      `}</style>
    </div>
  );
}

export { GRADE_TONES };
