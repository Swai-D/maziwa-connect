import { notFound } from "next/navigation";
import { requireSection } from "@/lib/auth/guard";
import { isLocale } from "@/i18n";
import { db } from "@/lib/db";
import { farmerScope } from "@/lib/farmers/queries";
import { intact } from "@/lib/receipts/core";
import { qrSvg, siteOrigin, verifyUrl } from "@/lib/receipts/qr";
import type { StatementData } from "@/lib/statements/core";
import StatementView from "@/components/receipt/StatementView";
import PrintBar from "./PrintBar";

export const dynamic = "force-dynamic";
export const metadata = { title: "Statement · Maziwa Connect" };

export default async function StatementPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSection("farmers");
  const { id } = await params;
  const s = (await db.farmerStatement.findFirst({
    where: { id, organizationId: session.organizationId, farmer: farmerScope(session) },
    select: { id: true, farmerId: true, code: true, locale: true, data: true, checksum: true },
  })) as { id: string; farmerId: string; code: string; locale: string; data: unknown; checksum: string } | null;
  if (!s || !intact(s.data, s.code, s.checksum, "statement")) notFound(); // never print a record that no longer matches
  return (
    <>
      <PrintBar id={s.id} farmerId={s.farmerId} />
      <div className="py-3">
        <StatementView data={s.data as StatementData} code={s.code} locale={isLocale(s.locale) ? s.locale : "sw"} qr={await qrSvg(verifyUrl(await siteOrigin(), s.code))} />
      </div>
    </>
  );
}
