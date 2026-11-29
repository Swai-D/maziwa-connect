import { getSession } from "@/lib/auth/guard";
import { canAccess } from "@/lib/auth/permissions";
import { isLocale } from "@/i18n";
import { db } from "@/lib/db";
import { farmerScope } from "@/lib/farmers/queries";
import { intact, type ReceiptData } from "@/lib/receipts/core";
import { receiptEscPos } from "@/lib/receipts/escpos";
import { siteOrigin, verifyUrl } from "@/lib/receipts/qr";

export const dynamic = "force-dynamic";

/** Raw ESC/POS bytes for a thermal printer. Same checks as the print page. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !canAccess(session.role, "deliveries")) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  const width = new URL(req.url).searchParams.get("width") === "80" ? 80 : 58;
  const r = (await db.receipt.findFirst({
    where: { id, organizationId: session.organizationId, delivery: farmerScope(session) },
    select: { number: true, code: true, locale: true, data: true, checksum: true },
  })) as { number: string; code: string; locale: string; data: unknown; checksum: string } | null;
  if (!r || !intact(r.data, r.code, r.checksum)) return new Response("Not found", { status: 404 });
  const bytes = receiptEscPos(r.data as ReceiptData, isLocale(r.locale) ? r.locale : "sw", verifyUrl(await siteOrigin(), r.code), r.code, width);
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="${r.number}-${width}mm.bin"`, "Cache-Control": "no-store" } });
}
