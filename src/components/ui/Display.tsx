import Link from "next/link";
import type { ReactNode } from "react";
import type { TFn } from "@/i18n";
import { avatarTone, initials, type Tone } from "@/lib/ui/format";
import { GRADE_TONES, gradeLabel, statusInfo, statusLabel } from "@/lib/ui/status";

export function Avatar({ name, large = false }: { name: string; large?: boolean }) {
  const tone = avatarTone(name);
  return (
    <span className={`cl-av ${large ? "lg" : ""} bg-${tone}-subtle text-${tone}`} title={name}>
      {initials(name)}
    </span>
  );
}

export function StatusBadge({ status, t }: { status: string; t: TFn }) {
  const s = statusInfo(status);
  return <span className={`badge rounded-pill bg-${s.tone}-subtle text-${s.tone} font-size-12`}>{statusLabel(status, t)}</span>;
}

export function GradeBadge({ grade, t }: { grade: string | null | undefined; t: TFn }) {
  const tone = (grade && GRADE_TONES[grade]) || "secondary";
  return <span className={`badge bg-${tone}-subtle text-${tone} font-size-12`}>{gradeLabel(grade, t)}</span>;
}

/** Dashboard number card (BRELA: dx-kpi). Pass pct to draw the meter. */
export function KpiCard({
  label,
  value,
  hint,
  tone,
  icon,
  iconImage,
  pct,
  alert = false,
}: {
  label: string;
  value: ReactNode;
  hint: string;
  tone: Tone;
  icon?: string;
  iconImage?: string;
  pct?: number;
  alert?: boolean;
}) {
  return (
    <div className="col-6 col-md-4 col-xl">
      <div className={`card dx-card dx-kpi mb-0 ${alert ? "dx-alert" : ""}`}>
        <div className="card-body">
          <div className="d-flex align-items-center justify-content-between mb-3">
            <span className={`dx-ic bg-${tone}-subtle text-${tone}`}>
              {iconImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={iconImage} alt="" width={28} height={28} />
              ) : (
                icon && <i className={`bx ${icon}`} />
              )}
            </span>
            {pct !== undefined && <span className={`dx-pct text-${tone}`}>{pct}%</span>}
          </div>
          <div className="dx-num">{value}</div>
          <div className="fw-medium dx-label">{label}</div>
          <div className="text-muted dx-s">{hint}</div>
          {pct !== undefined && (
            <div className={`dx-meter bg-${tone}-subtle`}>
              <span className={`bg-${tone}`} style={{ width: `${pct}%` }} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  text,
  icon = "bx-party",
  tone = "success",
}: {
  title: string;
  text?: string;
  icon?: string;
  tone?: Tone;
}) {
  return (
    <div className="dx-empty">
      <span className={`dx-ic bg-${tone}-subtle text-${tone} mb-2`}>
        <i className={`bx ${icon}`} />
      </span>
      <div className="fw-semibold">{title}</div>
      {text && <div className="text-muted dx-s">{text}</div>}
    </div>
  );
}

/** A coloured-stripe list row (BRELA: dx-row). */
export function ListRow({
  href,
  tone,
  title,
  subtitle,
  end,
  who,
}: {
  href: string;
  tone: Tone;
  title: ReactNode;
  subtitle?: ReactNode;
  end?: ReactNode;
  who?: ReactNode;
}) {
  return (
    <Link href={href} className="dx-row">
      <span className={`dx-stripe bg-${tone}`} />
      <div className="dx-main">
        <div className="fw-semibold text-truncate">{title}</div>
        {subtitle && <div className="text-muted dx-s text-truncate">{subtitle}</div>}
      </div>
      {end && <div className="dx-end">{end}</div>}
      {who && <span className="dx-who">{who}</span>}
    </Link>
  );
}
