import { headers } from "next/headers";
import Link from "next/link";
import { isLocale } from "@/i18n";
import { getT } from "@/i18n/server";
import { clientIp } from "@/lib/security/client-ip";
import { checkLimit, forIp, POLICIES, recordFailure } from "@/lib/security/rate-limit";
import { db } from "@/lib/db";
import { intact, normalizeCode, type ReceiptData } from "@/lib/receipts/core";
import { qrSvg, siteOrigin, verifyUrl } from "@/lib/receipts/qr";
import ReceiptView from "@/components/receipt/ReceiptView";
import StatementView from "@/components/receipt/StatementView";
import type { StatementData } from "@/lib/statements/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Check a receipt · Agrismart", robots: { index: false, follow: false } };

/** Public: anyone holding the code can check a receipt. It shows only what is on the paper, and whether the record
 *  still matches what was issued. Wrong codes are throttled so codes cannot be guessed. */
export default async function VerifyPage({ params }: { params: Promise<{ code: string }> }) {
  const { t } = await getT();
  const h = await headers();
  const ip = clientIp(h);
  const throttle = `verify|${ip}`;
  const policy = forIp(POLICIES.verifyIp, ip);
  const code = normalizeCode(decodeURIComponent((await params).code).slice(0, 40));

  const message = (text: string, tone: "warning" | "danger") => (
    <div className="container py-5" style={{ maxWidth: 480 }}>
      <div className={`alert alert-${tone}`}>{text}</div>
      <Link href="/verify" className="btn btn-light">{t("receipt.verifyTitle")}</Link>
    </div>
  );

  const limit = await checkLimit(throttle, policy);
  if (limit === "limited") return message(t("receipt.tooMany"), "warning");
  if (limit === "unavailable") return message(t("receipt.unavailable"), "warning");
  const r = code
    ? ((await db.receipt.findUnique({ where: { code }, select: { code: true, locale: true, data: true, checksum: true } })) as { code: string; locale: string; data: unknown; checksum: string } | null)
    : null;
  const st = !r && code ? ((await db.farmerStatement.findUnique({ where: { code }, select: { code: true, locale: true, data: true, checksum: true } })) as { code: string; locale: string; data: unknown; checksum: string } | null) : null;
  if (!r && !st) {
    await recordFailure(throttle, policy);
    return message(t("receipt.notFound"), "warning");
  }
  if (st) {
    const good = intact(st.data, st.code, st.checksum, "statement");
    return (
      <div className="container py-4">
        <div className={`alert alert-${good ? "success" : "danger"} text-center mx-auto`} style={{ maxWidth: 820 }}>
          <i className={`bx ${good ? "bx-check-shield" : "bx-error"} me-1`} />
          {t(good ? "receipt.genuine" : "receipt.altered")}
        </div>
        {good && <StatementView data={st.data as StatementData} code={st.code} locale={isLocale(st.locale) ? st.locale : "sw"} qr={await qrSvg(verifyUrl(await siteOrigin(), st.code))} />}
      </div>
    );
  }
  if (!r) return null;
  const ok = intact(r.data, r.code, r.checksum);
  return (
    <div className="container py-4">
      <div className={`alert alert-${ok ? "success" : "danger"} text-center mx-auto`} style={{ maxWidth: 720 }}>
        <i className={`bx ${ok ? "bx-check-shield" : "bx-error"} me-1`} />
        {t(ok ? "receipt.genuine" : "receipt.altered")}
      </div>
      {ok && <ReceiptView data={r.data as ReceiptData} code={r.code} locale={isLocale(r.locale) ? r.locale : "sw"} qr={await qrSvg(verifyUrl(await siteOrigin(), r.code))} />}
    </div>
  );
}
