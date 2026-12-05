import { headers } from "next/headers";
import { getT } from "@/i18n/server";
import { clientIp } from "@/lib/security/client-ip";
import { checkLimit, forIp, POLICIES, recordFailure, worstLimit, type Policy } from "@/lib/security/rate-limit";
import { db } from "@/lib/db";
import { normalizeTrackingCode, validLast4 } from "@/lib/track";
import { GradeBadge, StatusBadge } from "@/components/ui/Display";
import { formatDate, formatLitres, formatTzs } from "@/lib/ui/format";
import { statusLabel } from "@/lib/ui/status";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("track.title")} · Agrismart`, robots: { index: false, follow: false } };
}

type Found = { number: string; status: string; litres: unknown; grade: string | null; pricePerLitre: unknown; totalAmount: unknown; createdAt: Date; events: { toStatus: string; createdAt: Date }[] };

export default async function TrackPage({ searchParams }: { searchParams: Promise<{ code?: string; last4?: string }> }) {
  const { t, locale } = await getT();
  const sp = await searchParams;
  const codeRaw = (sp.code ?? "").slice(0, 20);
  const last4 = (sp.last4 ?? "").trim().slice(0, 4);
  const asked = !!(sp.code || sp.last4);
  const code = normalizeTrackingCode(codeRaw);

  const ip = clientIp(await headers());
  // Limits per visitor and per code, so the four digits cannot be tried one by one.
  const keys: [string, Policy][] = [[`track|ip|${ip}`, forIp(POLICIES.trackIp, ip)], [`track|code|${code ?? codeRaw.toUpperCase()}`, POLICIES.trackOrder]];
  let state: "form" | "limited" | "unavailable" | "notfound" | "found" = "form";
  let d: Found | null = null;

  if (asked) {
    const limit = worstLimit(await Promise.all(keys.map(([k, p]) => checkLimit(k, p))));
    if (limit === "limited") state = "limited";
    else if (limit === "unavailable") state = "unavailable";
    else if (!code || !validLast4(last4)) {
      await Promise.all(keys.map(([k, p]) => recordFailure(k, p)));
      state = "notfound";
    } else {
      const rows = (await db.delivery.findMany({
        where: { trackingCode: code, farmer: { phone: { endsWith: last4 } } },
        take: 2,
        select: { number: true, status: true, litres: true, grade: true, pricePerLitre: true, totalAmount: true, createdAt: true, events: { orderBy: { createdAt: "asc" }, select: { toStatus: true, createdAt: true } } },
      })) as Found[];
      if (rows.length === 1) {
        d = rows[0];
        state = "found";
      } else {
        await Promise.all(keys.map(([k, p]) => recordFailure(k, p))); // none, or ambiguous across centres: say the same thing
        state = "notfound";
      }
    }
  }

  return (
    <div className="container py-5" style={{ maxWidth: 560 }}>
      <h3 className="mb-1">{t("track.title")}</h3>
      <p className="text-muted">{t("track.text")}</p>
      <form method="get" className="row g-2 mb-4">
        <div className="col-sm-6">
          <label className="form-label">{t("track.code")}</label>
          <input name="code" className="form-control" placeholder="K7Q2M-9XD4R" defaultValue={codeRaw} maxLength={20} autoComplete="off" autoCapitalize="characters" />
        </div>
        <div className="col-sm-3">
          <label className="form-label">{t("track.last4")}</label>
          <input name="last4" className="form-control" inputMode="numeric" pattern="\d{4}" placeholder="1234" defaultValue={last4} maxLength={4} autoComplete="off" />
        </div>
        <div className="col-sm-3 d-flex align-items-end">
          <button className="btn btn-primary w-100">{t("track.check")}</button>
        </div>
      </form>
      {state === "limited" && <div className="alert alert-warning">{t("track.limited")}</div>}
      {state === "unavailable" && <div className="alert alert-warning">{t("track.unavailable")}</div>}
      {state === "notfound" && <div className="alert alert-warning">{t("track.notFound")}</div>}
      {state === "found" && d && (
        <div className="card">
          <div className="card-body">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h5 className="mb-0">{d.number}</h5>
              <StatusBadge status={d.status} t={t} />
            </div>
            <div className="d-flex justify-content-between py-1 border-bottom"><span className="text-muted">{t("delivery.colLitres")}</span><span>{formatLitres(Number(d.litres), locale)}</span></div>
            <div className="d-flex justify-content-between py-1 border-bottom"><span className="text-muted">{t("delivery.colGrade")}</span><GradeBadge grade={d.grade} t={t} /></div>
            <div className="d-flex justify-content-between py-1 border-bottom"><span className="text-muted">{t("delivery.pricePerLitre")}</span><span>{d.pricePerLitre === null ? t("delivery.notPriced") : formatTzs(Number(d.pricePerLitre), locale)}</span></div>
            <div className="d-flex justify-content-between py-1"><span className="text-muted">{t("delivery.total")}</span><span className="fw-bold">{d.totalAmount === null ? "—" : formatTzs(Number(d.totalAmount), locale)}</span></div>
            <ul className="dx-tl list-unstyled mt-4 mb-0">
              {d.events.map((e, i) => (
                <li key={i}>
                  <span className="dx-dot" />
                  <b>{statusLabel(e.toStatus, t)}</b>
                  <div className="text-muted dx-s">{formatDate(e.createdAt, locale)}</div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
