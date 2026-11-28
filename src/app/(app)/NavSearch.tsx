"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useT } from "@/i18n/client";
import type { ShellNavItem } from "./AppShell";

/** Topbar search (BRELA: universal search). For now it jumps to pages; farmers and deliveries
 *  are added to the suggestions when those lists exist. */
export default function NavSearch({ nav }: { nav: ShellNavItem[] }) {
  const t = useT();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(0);

  const hits = useMemo(() => {
    const term = q.trim().toLowerCase();
    return term ? nav.filter((n) => n.label.toLowerCase().includes(term)) : [];
  }, [q, nav]);

  function go(href: string) {
    setOpen(false);
    setQ("");
    router.push(href);
  }

  function mark(label: string) {
    const i = label.toLowerCase().indexOf(q.trim().toLowerCase());
    if (i < 0) return label;
    const n = q.trim().length;
    return (
      <>
        {label.slice(0, i)}
        <mark>{label.slice(i, i + n)}</mark>
        {label.slice(i + n)}
      </>
    );
  }

  return (
    <form
      className="app-search d-none d-sm-block"
      onSubmit={(e) => {
        e.preventDefault();
        if (hits[sel]) go(hits[sel].href);
      }}
    >
      <div className="position-relative">
        <input
          type="search"
          className="form-control"
          placeholder={t("topbar.searchPlaceholder")}
          value={q}
          autoComplete="off"
          onChange={(e) => {
            setQ(e.target.value);
            setSel(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setSel((s) => Math.min(hits.length - 1, s + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setSel((s) => Math.max(0, s - 1));
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
        />
        <button className="btn btn-primary" type="submit" aria-label={t("topbar.search")}>
          <i className="bx bx-search-alt align-middle" />
        </button>
        <div className={`us-box${open && q.trim() ? " open" : ""}`}>
          {hits.length ? (
            <>
              <div className="us-head">{t("topbar.goTo")}</div>
              {hits.map((h, i) => (
                <a
                  key={h.href}
                  href={h.href}
                  className={`us-item${i === sel ? " sel" : ""}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    go(h.href);
                  }}
                >
                  <i className={`bx ${h.icon}`} />
                  <span className="flex-grow-1">
                    <span className="us-t">{mark(h.label)}</span>
                  </span>
                  <i className="bx bx-right-arrow-alt us-go" />
                </a>
              ))}
            </>
          ) : (
            <div className="us-empty">{t("topbar.noMatch", { q })}</div>
          )}
        </div>
      </div>
    </form>
  );
}
