"use client";

import { PROVIDERS, PROVIDER_IDS, isProvider } from "@/lib/assistant/providers";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/Feedback";
import Modal from "@/components/ui/Modal";
import { LOCALES, LOCALE_NAMES, type Key } from "@/i18n";
import { useT } from "@/i18n/client";
import { SHOP_ROLES, type Role } from "@/lib/auth/permissions";
import { saveLlm, testLlm, saveOrganization, savePayouts, saveSms, type SettingsResult } from "@/lib/settings/actions";
import { createUser, resetUserMfa, resetUserPassword, updateUser, type UserResult } from "@/lib/users/actions";

type U = { id: string; name: string; email: string; role: string; active: boolean; locale: string | null; centerId: string | null; centerName: string | null; mfa: boolean };
type Center = { id: string; name: string };

/** Runs a save, shows the result as a toast and refreshes the page. */
function useSave() {
  const t = useT();
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  async function run(fn: () => Promise<SettingsResult | UserResult>, done: string, after?: () => void) {
    setBusy(true);
    setError(undefined);
    try {
      const r = await fn();
      if (r.ok) {
        toast(done);
        after?.();
        router.refresh();
      } else setError(t(r.error));
    } catch {
      setError(t("settings.err.server"));
    } finally {
      setBusy(false);
    }
  }
  return { run, busy, error, setError };
}

const Field = ({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) => (
  <div className="mb-3">
    <label className="form-label">{label}</label>
    {children}
    {hint && <div className="text-muted dx-s mt-1">{hint}</div>}
  </div>
);

export function UsersPanel({ users, centers, meId }: { users: U[]; centers: Center[]; meId: string }) {
  const t = useT();
  const { run, busy, error, setError } = useSave();
  const blank = { id: "", name: "", email: "", role: "OPERATOR" as Role, centerId: "", locale: "", active: true, password: "" };
  const [form, setForm] = useState<typeof blank | null>(null);
  const [pw, setPw] = useState<{ id: string; name: string; password: string } | null>(null);
  const needsCenter = form && (form.role === "OPERATOR" || form.role === "CENTER_MANAGER");

  return (
    <div className="card dx-card">
      <div className="card-body">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h5 className="card-title mb-0">{t("settings.users.title")}</h5>
          <button className="btn btn-primary btn-sm" onClick={() => { setError(undefined); setForm({ ...blank }); }}>
            <i className="bx bx-plus me-1" />{t("settings.users.add")}
          </button>
        </div>
        <div className="table-responsive">
          <table className="table align-middle mb-0">
            <thead>
              <tr>
                <th>{t("settings.users.colName")}</th>
                <th>{t("settings.users.colRole")}</th>
                <th className="d-none d-md-table-cell">{t("settings.users.colCenter")}</th>
                <th>{t("settings.users.colStatus")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="fw-semibold">{u.name}<div className="text-muted dx-s fw-normal">{u.email}</div></td>
                  <td>{t(`roles.${u.role}` as Key)}</td>
                  <td className="d-none d-md-table-cell">{u.centerName ?? t("settings.users.noCenter")}</td>
                  <td><span className={`badge bg-${u.active ? "success" : "secondary"}-subtle text-${u.active ? "success" : "secondary"}`}>{u.active ? t("settings.users.active") : t("settings.users.stopped")}</span></td>
                  <td className="text-end">
                    <div className="d-flex gap-2 justify-content-end flex-wrap">
                      <button className="btn btn-sm btn-light" onClick={() => { setError(undefined); setForm({ id: u.id, name: u.name, email: u.email, role: u.role as Role, centerId: u.centerId ?? "", locale: u.locale ?? "", active: u.active, password: "" }); }}>{t("settings.users.edit")}</button>
                      <button className="btn btn-sm btn-light" onClick={() => { setError(undefined); setPw({ id: u.id, name: u.name, password: "" }); }}>{t("settings.users.resetPassword")}</button>
                      {u.mfa && u.id !== meId && (
                        <button className="btn btn-sm btn-light" onClick={() => { if (window.confirm(t("mfa.adminResetConfirm", { name: u.name }))) run(() => resetUserMfa(u.id), t("mfa.adminResetDone")); }}>{t("mfa.adminReset")}</button>
                      )}
                      {u.id === meId && <span className="badge bg-primary-subtle text-primary align-self-center">•</span>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={!!form}
        title={form?.id ? t("settings.users.edit") : t("settings.users.add")}
        busy={busy}
        error={error}
        onClose={() => setForm(null)}
        onOk={() =>
          form
            ? run(
                () =>
                  form.id
                    ? updateUser(form.id, { name: form.name, role: form.role, centerId: form.centerId, locale: form.locale }, form.active)
                    : createUser({ name: form.name, email: form.email, role: form.role, centerId: form.centerId, locale: form.locale }, form.password),
                form.id ? t("settings.users.updated") : t("settings.users.created"),
                () => setForm(null),
              )
            : undefined
        }
      >
        {form && (
          <>
            <Field label={t("settings.users.fName")}><input className="form-control" value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            {!form.id && <Field label={t("settings.users.fEmail")}><input className="form-control" type="email" value={form.email} maxLength={120} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>}
            <Field label={t("settings.users.fRole")}>
              <select className="form-select" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
                {SHOP_ROLES.map((r) => <option key={r} value={r}>{t(`roles.${r}` as Key)}</option>)}
              </select>
            </Field>
            {needsCenter && (
              <Field label={t("settings.users.fCenter")}>
                <select className="form-select" value={form.centerId} onChange={(e) => setForm({ ...form, centerId: e.target.value })}>
                  <option value="" />
                  {centers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
            )}
            <Field label={t("settings.users.fLanguage")}>
              <select className="form-select" value={form.locale} onChange={(e) => setForm({ ...form, locale: e.target.value })}>
                <option value="">{t("settings.users.orgDefault")}</option>
                {LOCALES.map((l) => <option key={l} value={l}>{LOCALE_NAMES[l]}</option>)}
              </select>
            </Field>
            {!form.id && <Field label={t("settings.users.fPassword")} hint={t("settings.users.passwordHint")}><input className="form-control" type="text" autoComplete="off" value={form.password} maxLength={200} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>}
            {form.id && (
              <div className="form-check">
                <input className="form-check-input" type="checkbox" id="canSignIn" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
                <label className="form-check-label" htmlFor="canSignIn">{t("settings.users.canSignIn")}</label>
              </div>
            )}
          </>
        )}
      </Modal>

      <Modal
        open={!!pw}
        title={pw ? t("settings.users.newPasswordTitle", { name: pw.name }) : ""}
        busy={busy}
        error={error}
        onClose={() => setPw(null)}
        onOk={() => (pw ? run(() => resetUserPassword(pw.id, pw.password), t("settings.users.passwordReset"), () => setPw(null)) : undefined)}
      >
        {pw && <Field label={t("settings.users.fPassword")} hint={t("settings.users.passwordHint")}><input className="form-control" type="text" autoComplete="off" value={pw.password} maxLength={200} onChange={(e) => setPw({ ...pw, password: e.target.value })} /></Field>}
      </Modal>
    </div>
  );
}

function Card({ title, help, children, onSave, busy, error }: { title: string; help?: string; children: React.ReactNode; onSave: () => void; busy: boolean; error?: string }) {
  const t = useT();
  return (
    <div className="card dx-card">
      <div className="card-body" style={{ maxWidth: 640 }}>
        <h5 className="card-title mb-1">{title}</h5>
        {help && <div className="text-muted dx-s mb-3">{help}</div>}
        {children}
        {error && <div className="text-danger mb-2">{error}</div>}
        <button className="btn btn-primary" disabled={busy} onClick={onSave}>{busy ? t("common.pleaseWait") : t("settings.save")}</button>
      </div>
    </div>
  );
}

export function OrgPanel({ org }: { org: { name: string; defaultLocale: string } }) {
  const t = useT();
  const { run, busy, error } = useSave();
  const [name, setName] = useState(org.name);
  const [loc, setLoc] = useState(org.defaultLocale);
  return (
    <Card title={t("settings.org.title")} help={t("settings.org.help")} busy={busy} error={error} onSave={() => run(() => saveOrganization({ name, defaultLocale: loc }), t("settings.saved"))}>
      <Field label={t("settings.org.name")}><input className="form-control" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label={t("settings.org.defaultLocale")}>
        <select className="form-select" value={loc} onChange={(e) => setLoc(e.target.value)}>
          {LOCALES.map((l) => <option key={l} value={l}>{LOCALE_NAMES[l]}</option>)}
        </select>
      </Field>
    </Card>
  );
}

export function SmsPanel({ sms }: { sms: { mode: string; username: string; from: string; hasPassword: boolean } }) {
  const t = useT();
  const { run, busy, error } = useSave();
  const [mode, setMode] = useState(sms.mode);
  const [username, setUsername] = useState(sms.username);
  const [password, setPassword] = useState("");
  const [clear, setClear] = useState(false);
  const [from, setFrom] = useState(sms.from);
  return (
    <Card title={t("settings.sms.title")} help={t("settings.sms.help")} busy={busy} error={error} onSave={() => run(() => saveSms({ mode, username, password, clearPassword: clear, from }), t("settings.saved"), () => { setPassword(""); setClear(false); })}>
      <Field label={t("settings.sms.mode")}>
        <select className="form-select" value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="mock">{t("settings.sms.modeMock")}</option>
          <option value="test">{t("settings.sms.modeTest")}</option>
          <option value="live">{t("settings.sms.modeLive")}</option>
        </select>
      </Field>
      <Field label={t("settings.sms.username")}><input className="form-control" autoComplete="off" value={username} maxLength={80} onChange={(e) => setUsername(e.target.value)} /></Field>
      <Field label={t("settings.sms.password")} hint={sms.hasPassword ? t("settings.sms.passwordSet") : undefined}>
        <input className="form-control" type="password" autoComplete="new-password" value={password} maxLength={200} onChange={(e) => setPassword(e.target.value)} />
        {sms.hasPassword && (
          <div className="form-check mt-2">
            <input className="form-check-input" type="checkbox" id="clrpw" checked={clear} onChange={(e) => setClear(e.target.checked)} />
            <label className="form-check-label" htmlFor="clrpw">{t("settings.sms.clearPassword")}</label>
          </div>
        )}
      </Field>
      <Field label={t("settings.sms.from")} hint={t("settings.sms.fromHelp")}><input className="form-control" value={from} maxLength={11} onChange={(e) => setFrom(e.target.value)} placeholder="AGRISMART" /></Field>
    </Card>
  );
}

export function AiPanel({ llm }: { llm: { provider: string; model: string; hasKey: boolean; consent: boolean } }) {
  const t = useT();
  const { run, busy, error } = useSave();
  const [provider, setProvider] = useState(llm.provider);
  const [model, setModel] = useState(llm.model || (isProvider(llm.provider) ? PROVIDERS[llm.provider].models[0] : ""));
  const [apiKey, setApiKey] = useState("");
  const [clear, setClear] = useState(false);
  const [consent, setConsent] = useState(llm.consent);
  return (
    <Card title={t("settings.ai.title")} help={t("settings.ai.help")} busy={busy} error={error} onSave={() => run(() => saveLlm({ provider, model, apiKey, clearKey: clear, consent }), t("settings.saved"), () => { setApiKey(""); setClear(false); })}>
      <Field label={t("settings.ai.provider")}>
        <select className="form-select" value={provider} onChange={(e) => { const p = e.target.value; setProvider(p); if (isProvider(p)) setModel(PROVIDERS[p].models[0]); }}>
          {PROVIDER_IDS.map((p) => <option key={p} value={p}>{PROVIDERS[p].label}</option>)}
        </select>
      </Field>
      <Field label={t("settings.ai.model")} hint={t("settings.ai.modelHelp")}><input className="form-control" list="ai-models" value={model} maxLength={120} onChange={(e) => setModel(e.target.value)} />
        <datalist id="ai-models">{isProvider(provider) && PROVIDERS[provider].models.map((m) => <option key={m} value={m} />)}</datalist>
      </Field>
      <Field label={t("settings.ai.apiKey")} hint={llm.hasKey ? t("settings.ai.keySet") : undefined}>
        <input className="form-control" type="password" autoComplete="new-password" value={apiKey} maxLength={300} onChange={(e) => setApiKey(e.target.value)} />
        {llm.hasKey && (
          <div className="form-check mt-2">
            <input className="form-check-input" type="checkbox" id="clrkey" checked={clear} onChange={(e) => setClear(e.target.checked)} />
            <label className="form-check-label" htmlFor="clrkey">{t("settings.ai.clearKey")}</label>
          </div>
        )}
      </Field>
      <div className="form-check mb-3">
        <input className="form-check-input" type="checkbox" id="aiconsent" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <label className="form-check-label" htmlFor="aiconsent">{t("settings.ai.consent")} <a href="/privacy" target="_blank" rel="noreferrer">{t("settings.ai.privacy")}</a></label>
      </div>
      {llm.hasKey && llm.consent && (
        <button type="button" className="btn btn-sm btn-outline-primary mb-3" disabled={busy} onClick={() => run(() => testLlm(), t("settings.ai.testOk"))}>{t("settings.ai.test")}</button>
      )}
    </Card>
  );
}

export function PayoutPanel({ payout }: { payout: { mode: string; origin: string; hasApiKey: boolean; hasPrivateKey: boolean } }) {
  const t = useT();
  const { run, busy, error } = useSave();
  const [mode, setMode] = useState(payout.mode);
  const [apiKey, setApiKey] = useState("");
  const [privateKey, setPrivateKey] = useState("");
  const [origin, setOrigin] = useState(payout.origin);
  const [clear, setClear] = useState(false);
  return (
    <Card title={t("settings.payout.title")} help={t("settings.payout.help")} busy={busy} error={error} onSave={() => run(() => savePayouts({ mode, apiKey, privateKey, origin, clearKeys: clear }), t("settings.saved"), () => { setApiKey(""); setPrivateKey(""); setClear(false); })}>
      <Field label={t("settings.payout.mode")}>
        <select className="form-select" value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="off">{t("settings.payout.modeOff")}</option>
          <option value="mock">{t("settings.payout.modeMock")}</option>
          <option value="sandbox">{t("settings.payout.modeSandbox")}</option>
          <option value="live">{t("settings.payout.modeLive")}</option>
        </select>
      </Field>
      <Field label={t("settings.payout.apiKey")} hint={payout.hasApiKey ? t("settings.payout.keySet") : undefined}>
        <input className="form-control" type="password" autoComplete="new-password" value={apiKey} maxLength={200} onChange={(e) => setApiKey(e.target.value)} />
      </Field>
      <Field label={t("settings.payout.privateKey")} hint={payout.hasPrivateKey ? t("settings.payout.keySet") : t("settings.payout.privateKeyHelp")}>
        <textarea className="form-control" rows={4} autoComplete="off" spellCheck={false} value={privateKey} maxLength={6000} onChange={(e) => setPrivateKey(e.target.value)} placeholder="-----BEGIN PRIVATE KEY-----" />
      </Field>
      <Field label={t("settings.payout.origin")} hint={t("settings.payout.originHelp")}>
        <input className="form-control" value={origin} maxLength={120} onChange={(e) => setOrigin(e.target.value)} placeholder="https://app.example.co.tz" />
      </Field>
      {(payout.hasApiKey || payout.hasPrivateKey) && (
        <div className="form-check mb-3">
          <input className="form-check-input" type="checkbox" id="clrpay" checked={clear} onChange={(e) => setClear(e.target.checked)} />
          <label className="form-check-label" htmlFor="clrpay">{t("settings.payout.clearKeys")}</label>
        </div>
      )}
    </Card>
  );
}
