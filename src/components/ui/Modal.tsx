"use client";

import { useT } from "@/i18n/client";
import { useEffect, type ReactNode } from "react";

/** Form modal (BRELA: modal()). The body is yours; the footer has Cancel and a primary button. */
export default function Modal({
  open,
  title,
  onClose,
  onOk,
  okLabel,
  busy = false,
  error,
  size,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  onOk: () => void | Promise<void>;
  okLabel?: string;
  busy?: boolean;
  error?: string;
  size?: "sm" | "lg" | "xl";
  children: ReactNode;
}) {
  const t = useT();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <>
      <div className="modal fade show" style={{ display: "block" }} tabIndex={-1} role="dialog" aria-modal="true">
        <div className={`modal-dialog${size ? ` modal-${size}` : ""}`}>
          <div className="modal-content">
            <div className="modal-header">
              <h5 className="modal-title">{title}</h5>
              <button className="btn-close" aria-label={t("common.close")} onClick={onClose} />
            </div>
            <div className="modal-body">
              {children}
              {error && <div className="text-danger mt-2">{error}</div>}
            </div>
            <div className="modal-footer">
              <button className="btn btn-light" onClick={onClose}>
                {t("common.cancel")}
              </button>
              <button className="btn btn-primary" onClick={onOk} disabled={busy}>
                {busy ? t("common.pleaseWait") : (okLabel ?? t("common.save"))}
              </button>
            </div>
          </div>
        </div>
      </div>
      <div className="modal-backdrop fade show" />
    </>
  );
}
