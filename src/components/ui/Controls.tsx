"use client";

import type { ReactNode } from "react";
import { useT } from "@/i18n/client";

/** Segmented filter buttons (BRELA: tp-seg). */
export function Seg<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="tp-seg" role="group">
      {options.map((o) => (
        <button key={o.value} type="button" className={o.value === value ? "on" : ""} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const t = useT();
  return (
    <div className="tp-search">
      <i className="bx bx-search" />
      <input type="search" className="form-control" value={value} placeholder={placeholder ?? t("common.searchPlaceholder")} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

/** "1–5 of 12" with previous/next (BRELA: the pager under lists). */
export function Pager({
  page,
  size,
  total,
  onPage,
}: {
  page: number;
  size: number;
  total: number;
  onPage: (p: number) => void;
}) {
  const t = useT();
  if (total === 0) return null;
  const pages = Math.max(1, Math.ceil(total / size));
  const from = (page - 1) * size + 1;
  const to = Math.min(total, page * size);
  return (
    <div className="d-flex justify-content-between align-items-center mt-3">
      <small className="text-muted">
        {t("common.range", { from, to, total })}
      </small>
      {pages > 1 && (
        <div className="d-flex align-items-center gap-2">
          <button type="button" className="btn btn-icon btn-light" title={t("common.previousPage")} aria-label={t("common.previousPage")} disabled={page <= 1} onClick={() => onPage(page - 1)}>
            <i className="bx bx-chevron-left" />
          </button>
          <small className="text-muted">
            {t("common.pageOf", { page, pages })}
          </small>
          <button type="button" className="btn btn-icon btn-light" title={t("common.nextPage")} aria-label={t("common.nextPage")} disabled={page >= pages} onClick={() => onPage(page + 1)}>
            <i className="bx bx-chevron-right" />
          </button>
        </div>
      )}
    </div>
  );
}
