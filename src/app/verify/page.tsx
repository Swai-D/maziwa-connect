import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { normalizeCode } from "@/lib/receipts/core";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("receipt.verifyTitle")} · Maziwa Connect` };
}

export default async function VerifyForm({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { t } = await getT();
  const raw = ((await searchParams).code ?? "").slice(0, 40);
  const code = raw ? normalizeCode(raw) : null;
  if (code) redirect(`/verify/${code}`);
  return (
    <div className="container py-5" style={{ maxWidth: 480 }}>
      <h3 className="mb-1">{t("receipt.verifyTitle")}</h3>
      <p className="text-muted">{t("receipt.verifyText")}</p>
      {raw && <div className="alert alert-warning">{t("receipt.notFound")}</div>}
      <form method="get" className="d-flex gap-2">
        <input name="code" className="form-control font-monospace" placeholder="K7M2-9QXA-4TBE" defaultValue={raw} maxLength={40} autoComplete="off" autoFocus />
        <button className="btn btn-primary">{t("receipt.check")}</button>
      </form>
    </div>
  );
}
