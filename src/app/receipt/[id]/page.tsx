import { notFound } from "next/navigation";
import { requireSection } from "@/lib/auth/guard";
import { isLocale } from "@/i18n";
import { db } from "@/lib/db";
import { farmerScope } from "@/lib/farmers/queries";
import { intact, type ReceiptData } from "@/lib/receipts/core";
import { qrSvg, siteOrigin, verifyUrl } from "@/lib/receipts/qr";
import ReceiptView, { type Paper } from "@/components/receipt/ReceiptView";
import PrintBar from "./PrintBar";

export const dynamic = "force-dynamic";
export const metadata = { title: "Receipt · Maziwa Connect" };

export default async function ReceiptPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ paper?: string }> }) {
  const session = await requireSection("deliveries");
  const { id } = await params;
  const paper: Paper = ["a4", "80", "58"].includes((await searchParams).paper ?? "") ? ((await searchParams).paper as Paper) : "a4";
  const r = (await db.receipt.findFirst({
    where: { id, organizationId: session.organizationId, delivery: farmerScope(session) },
    select: { id: true, deliveryId: true, code: true, locale: true, data: true, checksum: true, printCount: true },
  })) as { id: string; deliveryId: string; code: string; locale: string; data: unknown; checksum: string; printCount: number } | null;
  if (!r) notFound();
  if (!intact(r.data, r.code, r.checksum)) notFound(); // never print a record that no longer matches what was issued
  const qr = await qrSvg(verifyUrl(await siteOrigin(), r.code));
  return (
    <>
      <PrintBar id={r.id} deliveryId={r.deliveryId} paper={paper} printCount={r.printCount} />
      <div className="py-3">
        <ReceiptView data={r.data as ReceiptData} code={r.code} locale={isLocale(r.locale) ? r.locale : "sw"} qr={qr} paper={paper} />
      </div>
    </>
  );
}
