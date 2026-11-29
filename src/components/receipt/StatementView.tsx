import { createT, type Locale } from "@/i18n";
import type { StatementData } from "@/lib/statements/core";
import { gradeLabel, statusLabel } from "@/lib/ui/status";

const money = (n: number) => `TZS ${Math.round(n).toLocaleString("en-US")}`;
const lit = (n: number) => String(Number(n.toFixed(2)));

/** The statement as printed (A4). Used by the print page and the public check page. */
export default function StatementView({ data, code, locale, qr }: { data: StatementData; code: string; locale: Locale; qr: string }) {
  const t = createT(locale);
  const tot = (label: string, value: string, strong = false) => (
    <div className="d-flex justify-content-between py-1 border-bottom">
      <span className="text-muted">{label}</span>
      <span className={strong ? "fw-bold" : "fw-medium"}>{value}</span>
    </div>
  );
  return (
    <div className="st">
      <div className="text-center mb-3">
        <div className="fw-bold fs-5">{data.organization}</div>
        <div className="text-muted">{data.center}</div>
        <div className="fw-semibold mt-2">{t("statement.title")}</div>
        <div className="text-muted dx-s">{t("statement.statementNo")} {data.number} · {data.issuedAt.slice(0, 10)}</div>
      </div>
      <div className="d-flex justify-content-between mb-2">
        <div><b>{data.farmer.name}</b><div className="text-muted dx-s">{data.farmer.code}</div></div>
        <div className="text-end text-muted dx-s">{t("statement.period")}<div className="text-body">{t("statement.periodLine", { from: data.period.from, to: data.period.to })}</div></div>
      </div>
      <table className="table table-sm align-middle">
        <thead>
          <tr>
            <th>{t("statement.colOrder")}</th>
            <th>{t("statement.colDate")}</th>
            <th className="text-end">{t("statement.colLitres")}</th>
            <th>{t("statement.colGrade")}</th>
            <th className="text-end">{t("statement.colPrice")}</th>
            <th className="text-end">{t("statement.colTotal")}</th>
            <th>{t("statement.colStatus")}</th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map((r) => (
            <tr key={r.number}>
              <td>{r.number}</td>
              <td>{r.date}</td>
              <td className="text-end">{lit(r.litres)}</td>
              <td>{gradeLabel(r.grade, t)}</td>
              <td className="text-end">{r.pricePerLitre === null ? "—" : Math.round(r.pricePerLitre).toLocaleString("en-US")}</td>
              <td className="text-end">{r.total === null ? "—" : Math.round(r.total).toLocaleString("en-US")}</td>
              <td>{statusLabel(r.status, t)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="ms-auto" style={{ maxWidth: 340 }}>
        <div className="fw-semibold dx-s text-uppercase text-muted">{t("statement.totals")}</div>
        {tot(t("statement.totalDeliveries"), String(data.totals.deliveries))}
        {tot(t("statement.totalLitres"), lit(data.totals.litres))}
        {tot(t("statement.totalGross"), money(data.totals.gross))}
        {tot(t("statement.totalPaid"), money(data.totals.paid))}
        {tot(t("statement.totalPending"), money(data.totals.pending), true)}
      </div>
      <div className="text-muted dx-s mt-2">{t("statement.note")}</div>
      <div className="text-center mt-3">
        <div className="st-qr mx-auto" dangerouslySetInnerHTML={{ __html: qr }} />
        <div className="dx-s text-muted mt-1">{t("receipt.scanToVerify")}</div>
        <div className="font-monospace fw-semibold">{code}</div>
      </div>
      <style>{`
        .st{background:#fff;color:#000;max-width:820px;margin:0 auto;padding:16px}
        .st-qr{width:110px;height:110px}
        .st-qr svg{width:100%;height:100%}
        @media print{body{background:#fff!important}.no-print{display:none!important}.st{padding:0}@page{margin:15mm}}
      `}</style>
    </div>
  );
}
