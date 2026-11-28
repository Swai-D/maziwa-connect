import type { ReactNode } from "react";

/** Page header (BRELA style): title and optional subtitle on the left, action buttons on the right. */
export default function PageTitle({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="row">
      <div className="col-12">
        <div className="page-title-box d-sm-flex align-items-center justify-content-between">
          <div>
            <h4 className="mb-1 font-size-18">{title}</h4>
            {subtitle && <p className="text-muted mb-0">{subtitle}</p>}
          </div>
          {actions && <div className="page-title-right d-flex flex-wrap gap-2">{actions}</div>}
        </div>
      </div>
    </div>
  );
}
