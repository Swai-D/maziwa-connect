import Link from "next/link";
import { requireSection } from "@/lib/auth/guard";
import { canAccess } from "@/lib/auth/permissions";
import { getDashboardData } from "@/lib/dashboard";
import { formatLitres, greeting, timeAgo } from "@/lib/ui/format";
import { DELIVERY_STATUSES, TONE_HEX, statusInfo } from "@/lib/ui/status";
import { EmptyState, GradeBadge, KpiCard, ListRow, StatusBadge } from "@/components/ui/Display";
import PageTitle from "../PageTitle";

export const metadata = { title: "Dashboard · Maziwa Connect" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await requireSection("dashboard");
  const data = await getDashboardData(session);
  const first = session.name.split(" ")[0];
  const hourEAT = (new Date().getUTCHours() + 3) % 24;
  const dateText = new Date().toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Dar_es_Salaam",
  });

  const header = (
    <PageTitle
      title={`${greeting(hourEAT)}, ${first}`}
      subtitle={
        data ? (
          data.counts.PENDING_APPROVAL && canAccess(session.role, "approvals") ? (
            <>
              {dateText} ·{" "}
              <Link href="/approvals" className="fw-semibold text-danger">
                {data.counts.PENDING_APPROVAL} deliver{data.counts.PENDING_APPROVAL === 1 ? "y needs" : "ies need"} your approval
              </Link>
            </>
          ) : (
            <>
              {dateText} · <span className="text-success fw-semibold">nothing urgent</span>
            </>
          )
        ) : (
          dateText
        )
      }
      actions={
        canAccess(session.role, "new-delivery") && (
          <Link href="/new-delivery" className="btn btn-primary">
            <i className="bx bx-plus me-1" />
            New delivery
          </Link>
        )
      }
    />
  );

  if (!data) {
    return (
      <>
        {header}
        <div className="card dx-card">
          <div className="card-body">
            <EmptyState tone="warning" icon="bx-error" title="The figures could not be loaded" text="The database did not answer. Try again in a moment." />
          </div>
        </div>
      </>
    );
  }

  const pct = (n: number) => (data.total ? Math.round((n / data.total) * 100) : 0);
  const c = data.counts;
  const withBank = c.SENT_TO_BANK + c.BANK_APPROVED;
  const problems = c.REJECTED + c.FAILED;
  const stepsLeft = data.steps.filter((s) => !s.done);
  const segments = DELIVERY_STATUSES.map((s) => ({ ...s, n: c[s.key], hex: TONE_HEX[s.tone] }));

  return (
    <>
      {header}

      {stepsLeft.length > 0 && (
        <div className="card dx-card ob-card mb-3">
          <div className="card-body">
            <h5 className="mb-1">
              <i className="bx bx-rocket me-1" />
              Getting started
            </h5>
            <div className="text-muted dx-s mb-2">
              {data.steps.length - stepsLeft.length} of {data.steps.length} done. Each step ticks itself when it is done.
            </div>
            <div className="progress mb-2" style={{ height: 6 }}>
              <div className="progress-bar" style={{ width: `${((data.steps.length - stepsLeft.length) / data.steps.length) * 100}%` }} />
            </div>
            <ul className="list-unstyled mb-0">
              {data.steps.map((s) => (
                <li key={s.key} className={`ob-step ${s.done ? "is-done" : ""}`}>
                  <i className={`bx ${s.done ? "bx-check-circle text-success" : "bx-circle text-muted"} me-2`} />
                  <div className="flex-grow-1 min-w-0">
                    <div className="fw-medium">{s.title}</div>
                    {!s.done && <div className="text-muted dx-s">{s.hint}</div>}
                  </div>
                  {!s.done && (
                    <Link href={s.href} className="btn btn-sm btn-primary">
                      Go
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="row g-3 mb-3 align-items-stretch">
        <KpiCard label="Litres today" value={formatLitres(data.litresToday)} hint={`${data.deliveriesToday} deliver${data.deliveriesToday === 1 ? "y" : "ies"} today`} tone="primary" icon="bx-droplet" />
        <KpiCard label="Awaiting approval" value={c.PENDING_APPROVAL} hint="price to be approved" tone="warning" icon="bx-time-five" pct={pct(c.PENDING_APPROVAL)} alert={c.PENDING_APPROVAL > 0} />
        <KpiCard label="With the bank" value={withBank} hint="sent, not yet paid" tone="info" icon="bx-transfer" pct={pct(withBank)} />
        <KpiCard label="Paid" value={c.PAID} hint="farmer has been paid" tone="success" icon="bx-check-circle" pct={pct(c.PAID)} />
        <KpiCard label="Rejected or failed" value={problems} hint="need a second look" tone="danger" icon="bx-error-circle" pct={pct(problems)} />
      </div>

      <div className="row g-3 mb-3">
        <div className="col-12">
          <div className="card dx-card mb-0">
            <div className="card-body">
              <h5 className="card-title mb-3">Delivery pipeline</h5>
              {data.total ? (
                <>
                  <div className="dx-bar" role="img" aria-label="Deliveries by status">
                    {segments.filter((s) => s.n).map((s) => (
                      <span key={s.key} style={{ flex: s.n, background: s.hex }} title={`${s.label}: ${s.n}`} />
                    ))}
                  </div>
                  <div className="dx-legend">
                    {segments.map((s) => (
                      <div key={s.key} className="dx-lg">
                        <i style={{ background: s.hex }} />
                        <div>
                          <div className="dx-lgn">{s.label}</div>
                          <div>
                            <b>{s.n}</b> <span className="text-muted dx-s">{pct(s.n)}%</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-muted mb-0">No deliveries yet. They appear here as soon as the first one is recorded.</p>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="row g-3">
        <div className="col-xl-7">
          <div className="card dx-card h-100 mb-0">
            <div className="card-body">
              <h5 className="card-title mb-0">{data.attentionKind === "approvals" ? "Waiting for your approval" : "Needs attention"}</h5>
              <div className="text-muted dx-s mb-2">
                {data.attentionKind === "approvals" ? "Oldest first" : "Rejected or failed deliveries"}
              </div>
              {data.attention.length ? (
                data.attention.map((d) => (
                  <ListRow
                    key={d.id}
                    href={data.attentionKind === "approvals" ? "/approvals" : "/deliveries"}
                    tone={statusInfo(d.status).tone}
                    title={d.farmer}
                    subtitle={`${formatLitres(d.litres)} L · ${timeAgo(d.createdAt)}`}
                    end={
                      <>
                        <StatusBadge status={d.status} />
                        <GradeBadge grade={d.grade} />
                      </>
                    }
                  />
                ))
              ) : (
                <EmptyState title="Nothing needs attention" text={data.attentionKind === "approvals" ? "No price is waiting for approval." : "No delivery was rejected or failed."} />
              )}
            </div>
          </div>
        </div>
        <div className="col-xl-5">
          <div className="card dx-card h-100 mb-0">
            <div className="card-body">
              <h5 className="card-title mb-3">Recent activity</h5>
              {data.activity.length ? (
                <ul className="dx-tl list-unstyled mb-0">
                  {data.activity.map((a) => (
                    <li key={a.id}>
                      <span className="dx-dot" />
                      <div>
                        <b>{a.farmer}</b> · {statusInfo(a.toStatus).label}
                      </div>
                      <div className="text-muted dx-s">{timeAgo(a.createdAt)}</div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted mb-0">No activity yet.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
