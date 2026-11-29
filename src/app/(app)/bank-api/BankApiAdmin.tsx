"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useConfirm, useToast } from "@/components/ui/Feedback";
import Modal from "@/components/ui/Modal";
import { useT } from "@/i18n/client";
import { createBankClient, rotateApiKey, saveWebhook, setBankActive, type AdminResult } from "@/lib/bank/admin";

type Client = { id: string; name: string; active: boolean; webhookUrl: string | null; hasSecret: boolean; createdAt: string };

export default function BankApiAdmin({ clients, isAdmin }: { clients: Client[]; isAdmin: boolean }) {
  const t = useT();
  const toast = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [hook, setHook] = useState<{ client: Client; url: string; renew: boolean } | null>(null);
  const [error, setError] = useState<string>();
  const [secret, setSecret] = useState<{ title: string; value: string } | null>(null);

  async function run(fn: () => Promise<AdminResult>, after?: (r: Extract<AdminResult, { ok: true }>) => void) {
    setBusy(true);
    setError(undefined);
    try {
      const r = await fn();
      if (r.ok) {
        after?.(r);
        router.refresh();
      } else {
        setError(t(r.error));
        toast(t(r.error), "warn");
      }
    } catch {
      toast(t("bankApi.err.server"), "error");
    } finally {
      setBusy(false);
    }
  }

  const showKey = (c: string, r: Extract<AdminResult, { ok: true }>) => r.apiKey && setSecret({ title: t("bankApi.keyTitle", { name: c }), value: r.apiKey });

  return (
    <div className="card dx-card">
      <div className="card-body">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h5 className="card-title mb-0">{t("bankApi.banksTitle")}</h5>
          {isAdmin && (
            <button className="btn btn-primary btn-sm" onClick={() => { setName(""); setError(undefined); setAdding(true); }}>
              <i className="bx bx-plus me-1" />{t("bankApi.addBank")}
            </button>
          )}
        </div>
        {clients.length === 0 ? (
          <div className="text-muted">{t("bankApi.noBanks")}</div>
        ) : (
          <div className="table-responsive">
            <table className="table align-middle mb-0">
              <thead>
                <tr>
                  <th>{t("bankApi.colName")}</th>
                  <th>{t("bankApi.colStatus")}</th>
                  <th className="d-none d-md-table-cell">{t("bankApi.colWebhook")}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {clients.map((c) => (
                  <tr key={c.id}>
                    <td className="fw-semibold">{c.name}<div className="text-muted dx-s fw-normal">{c.createdAt}</div></td>
                    <td><span className={`badge bg-${c.active ? "success" : "secondary"}-subtle text-${c.active ? "success" : "secondary"}`}>{c.active ? t("bankApi.active") : t("bankApi.inactive")}</span></td>
                    <td className="d-none d-md-table-cell text-muted dx-s">{c.webhookUrl ?? t("bankApi.noWebhook")}</td>
                    <td className="text-end">
                      {isAdmin && (
                        <div className="d-flex gap-2 justify-content-end flex-wrap">
                          <button className="btn btn-sm btn-light" disabled={busy} onClick={() => { setError(undefined); setHook({ client: c, url: c.webhookUrl ?? "", renew: false }); }}>{t("bankApi.webhook")}</button>
                          <button
                            className="btn btn-sm btn-light"
                            disabled={busy}
                            onClick={async () => {
                              if (await confirm(t("bankApi.rotateConfirm", { name: c.name }), { danger: true, icon: "bx-key" })) await run(() => rotateApiKey(c.id), (r) => showKey(c.name, r));
                            }}
                          >
                            {t("bankApi.rotate")}
                          </button>
                          <button
                            className={`btn btn-sm ${c.active ? "btn-outline-danger" : "btn-outline-success"}`}
                            disabled={busy}
                            onClick={async () => {
                              if (c.active && !(await confirm(t("bankApi.disableConfirm", { name: c.name }), { danger: true }))) return;
                              await run(() => setBankActive(c.id, !c.active));
                            }}
                          >
                            {c.active ? t("bankApi.disable") : t("bankApi.enable")}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={adding}
        title={t("bankApi.addBank")}
        busy={busy}
        error={error}
        onClose={() => setAdding(false)}
        onOk={() => run(() => createBankClient(name), (r) => { setAdding(false); showKey(name.trim(), r); })}
      >
        <label className="form-label">{t("bankApi.nameLabel")}</label>
        <input className="form-control" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={t("bankApi.namePlaceholder")} autoFocus />
      </Modal>

      <Modal
        open={!!hook}
        title={t("bankApi.webhook")}
        busy={busy}
        error={error}
        onClose={() => setHook(null)}
        onOk={() =>
          hook
            ? run(() => saveWebhook(hook.client.id, hook.url, hook.renew), (r) => {
                setHook(null);
                toast(t("bankApi.saved"));
                if (r.webhookSecret) setSecret({ title: t("bankApi.secretTitle"), value: r.webhookSecret });
              })
            : undefined
        }
      >
        {hook && (
          <>
            <label className="form-label">{t("bankApi.webhookUrl")}</label>
            <input className="form-control" value={hook.url} onChange={(e) => setHook({ ...hook, url: e.target.value })} placeholder="https://" inputMode="url" />
            <div className="text-muted dx-s mt-1">{t("bankApi.webhookHelp")}</div>
            {hook.client.hasSecret && (
              <div className="form-check mt-3">
                <input className="form-check-input" type="checkbox" id="renew" checked={hook.renew} onChange={(e) => setHook({ ...hook, renew: e.target.checked })} />
                <label className="form-check-label" htmlFor="renew">{t("bankApi.renewSecret")}</label>
              </div>
            )}
          </>
        )}
      </Modal>

      <Modal open={!!secret} title={secret?.title ?? ""} onClose={() => setSecret(null)} onOk={() => setSecret(null)} okLabel={t("common.close")}>
        {secret && (
          <>
            <div className="alert alert-warning py-2">{t("bankApi.secretWarn")}</div>
            <input className="form-control font-monospace" readOnly value={secret.value} onFocus={(e) => e.target.select()} />
            <button
              className="btn btn-sm btn-light mt-2"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(secret.value);
                  toast(t("bankApi.copied"));
                } catch {
                  toast(t("bankApi.copyFailed"), "warn");
                }
              }}
            >
              <i className="bx bx-copy me-1" />{t("bankApi.copy")}
            </button>
          </>
        )}
      </Modal>
    </div>
  );
}
