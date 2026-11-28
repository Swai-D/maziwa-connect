"use client";

import { useT } from "@/i18n/client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

/* ---------- Toasts (BRELA: toast()) ---------- */

export type ToastType = "success" | "error" | "warn" | "info";
const TOAST_ICON: Record<ToastType, string> = {
  success: "bx-check-circle",
  error: "bx-error-circle",
  warn: "bx-error",
  info: "bx-info-circle",
};

type ToastItem = { id: number; msg: string; type: ToastType; show: boolean };
type ToastFn = (msg: string, type?: ToastType, ms?: number) => void;

/* ---------- Confirm dialog (BRELA: ask()) ---------- */

export type ConfirmOptions = { title?: string; ok?: string; danger?: boolean; icon?: string };
type ConfirmFn = (msg: string, opts?: ConfirmOptions) => Promise<boolean>;

const ToastCtx = createContext<ToastFn | null>(null);
const ConfirmCtx = createContext<ConfirmFn | null>(null);

export function useToast(): ToastFn {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error("useToast must be used inside <FeedbackProvider>");
  return ctx;
}

export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmCtx);
  if (!ctx) throw new Error("useConfirm must be used inside <FeedbackProvider>");
  return ctx;
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const seq = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((t) => t.map((x) => (x.id === id ? { ...x, show: false } : x)));
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 300);
  }, []);

  const toast = useCallback<ToastFn>(
    (msg, type = "success", ms = 4200) => {
      const id = ++seq.current;
      setToasts((t) => [...t, { id, msg, type, show: false }]);
      requestAnimationFrame(() =>
        setToasts((t) => t.map((x) => (x.id === id ? { ...x, show: true } : x))),
      );
      setTimeout(() => dismiss(id), ms);
    },
    [dismiss],
  );

  const [dialog, setDialog] = useState<{
    msg: string;
    opts: ConfirmOptions;
    resolve: (v: boolean) => void;
  } | null>(null);

  const confirm = useCallback<ConfirmFn>(
    (msg, opts = {}) => new Promise<boolean>((resolve) => setDialog({ msg, opts, resolve })),
    [],
  );
  const close = (v: boolean) => {
    dialog?.resolve(v);
    setDialog(null);
  };

  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialog]);

  return (
    <ToastCtx.Provider value={toast}>
      <ConfirmCtx.Provider value={confirm}>
        {children}
        <div id="toast-box" aria-live="polite">
          {toasts.map((item) => (
            <div key={item.id} className={`btoast ${item.type}${item.show ? " show" : ""}`} role="status">
              <i className={`bx ${TOAST_ICON[item.type]}`} />
              <div className="flex-grow-1">{item.msg}</div>
              <button type="button" className="bt-x" aria-label={t("common.dismiss")} onClick={() => dismiss(item.id)}>
                &times;
              </button>
            </div>
          ))}
        </div>
        {dialog && (
          <>
            <div className="modal fade show" style={{ display: "block" }} tabIndex={-1} role="dialog" aria-modal="true">
              <div className="modal-dialog modal-dialog-centered modal-sm">
                <div className={`modal-content confirm-box ${dialog.opts.danger ? "danger" : ""}`}>
                  <div className="modal-body text-center pt-4">
                    <div className="confirm-ico">
                      <i className={`bx ${dialog.opts.icon ?? (dialog.opts.danger ? "bx-trash" : "bx-help-circle")}`} />
                    </div>
                    <h5 className="mb-1">{dialog.opts.title ?? t("common.areYouSure")}</h5>
                    <p className="text-muted mb-0">{dialog.msg}</p>
                  </div>
                  <div className="modal-footer justify-content-center border-0 pt-0">
                    <button className="btn btn-light px-4" onClick={() => close(false)}>
                      {t("common.cancel")}
                    </button>
                    <button className={`btn ${dialog.opts.danger ? "btn-danger" : "btn-primary"} px-4`} onClick={() => close(true)} autoFocus>
                      {dialog.opts.ok ?? t("common.yesContinue")}
                    </button>
                  </div>
                </div>
              </div>
            </div>
            <div className="modal-backdrop fade show" />
          </>
        )}
      </ConfirmCtx.Provider>
    </ToastCtx.Provider>
  );
}
