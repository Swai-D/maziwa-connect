"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import AuthShell from "@/components/auth/AuthShell";
import type { Key } from "@/i18n";
import { useT } from "@/i18n/client";
import LanguageSwitcher from "@/i18n/LanguageSwitcher";
import { confirmMfaSetup, disableMfa, regenerateRecoveryCodes, startMfaSetup } from "@/lib/auth/mfa-actions";

type Setup = { secret: string; qr: string };

export default function SecurityPanel({ enabled, required, codesLeft, recovered, home }: { enabled: boolean; required: boolean; codesLeft: number; recovered: boolean; home: string }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"none" | "regen" | "off">("none");

  const fail = (k: Key) => setError(t(k));
  const run = (fn: () => Promise<void>) => { setError(null); start(fn); };

  const begin = () => run(async () => { const r = await startMfaSetup(); if (r.ok) setSetup({ secret: r.secret, qr: r.qr }); else fail(r.error); });
  const confirm = () => run(async () => { const r = await confirmMfaSetup(code); if (r.ok) { setCodes(r.codes); setSetup(null); setCode(""); } else fail(r.error); });
  const regen = () => run(async () => { const r = await regenerateRecoveryCodes(password); if (r.ok) { setCodes(r.codes); setMode("none"); setPassword(""); } else fail(r.error); });
  const off = () => run(async () => { const r = await disableMfa(password, code); if (r.ok) { setMode("none"); setPassword(""); setCode(""); router.refresh(); } else fail(r.error); });

  if (codes) {
    return (
      <AuthShell headerRight={<LanguageSwitcher />}>
        <h1 className="auth-title text-center">{t("mfa.recoveryTitle")}</h1>
        <p className="auth-sub text-center">{t("mfa.recoveryText")}</p>
        <ul className="list-unstyled font-monospace text-center fs-5 my-3">{codes.map((c) => <li key={c}>{c}</li>)}</ul>
        <button className="btn btn-primary w-100" onClick={() => { setCodes(null); router.push(home); router.refresh(); }}>{t("mfa.recoverySaved")}</button>
      </AuthShell>
    );
  }

  return (
    <AuthShell headerRight={<LanguageSwitcher />}>
      <div className="text-center">
        <h1 className="auth-title">{t("mfa.title")}</h1>
        <p className="auth-sub">{t("mfa.intro")}</p>
      </div>
      {required && !enabled && <div className="alert alert-warning py-2">{t("mfa.requiredNote")}</div>}
      {recovered && <div className="alert alert-warning py-2">{t("mfa.recoveredNote")}</div>}
      {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}

      {!enabled && !setup && <button className="btn btn-primary w-100" onClick={begin} disabled={pending}>{t("mfa.setupStart")}</button>}

      {!enabled && setup && (
        <div>
          <p className="text-muted dx-s">{t("mfa.scanText")}</p>
          <div className="mx-auto my-3" style={{ width: 200, background: "#fff", padding: 8 }} dangerouslySetInnerHTML={{ __html: setup.qr }} />
          <p className="text-center dx-s"><span className="text-muted">{t("mfa.keyLabel")}: </span><code>{setup.secret}</code></p>
          <label className="form-label" htmlFor="mfa-setup-code">{t("mfa.enterCode")}</label>
          <input id="mfa-setup-code" className="form-control text-center mb-3" value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="123456" />
          <button className="btn btn-primary w-100" onClick={confirm} disabled={pending}>{t("mfa.confirm")}</button>
        </div>
      )}

      {enabled && (
        <div>
          <div className="alert alert-success py-2">{t("mfa.statusOn")} · {t("mfa.codesLeft", { n: codesLeft })}</div>
          {mode === "none" && (
            <div className="d-grid gap-2">
              <button className="btn btn-light" onClick={() => { setMode("regen"); setError(null); }}>{t("mfa.regenerate")}</button>
              {required ? <p className="text-muted dx-s mb-0">{t("mfa.cannotOff")}</p> : <button className="btn btn-light" onClick={() => { setMode("off"); setError(null); }}>{t("mfa.turnOff")}</button>}
            </div>
          )}
          {mode !== "none" && (
            <div>
              <p className="text-muted dx-s">{mode === "regen" ? t("mfa.regenText") : t("mfa.turnOffText")}</p>
              <label className="form-label" htmlFor="mfa-pw">{t("mfa.passwordLabel")}</label>
              <input id="mfa-pw" type="password" className="form-control mb-3" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
              {mode === "off" && (
                <>
                  <label className="form-label" htmlFor="mfa-off-code">{t("mfa.enterCode")}</label>
                  <input id="mfa-off-code" className="form-control text-center mb-3" value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={7} />
                </>
              )}
              <div className="d-flex gap-2">
                <button className="btn btn-primary flex-fill" onClick={mode === "regen" ? regen : off} disabled={pending}>{mode === "regen" ? t("mfa.regenerate") : t("mfa.turnOff")}</button>
                <button className="btn btn-light" onClick={() => { setMode("none"); setPassword(""); setCode(""); setError(null); }}>{t("mfa.cancel")}</button>
              </div>
            </div>
          )}
        </div>
      )}
      {(enabled || !required) && <div className="mt-3 text-center"><Link href={home}>{t("account.back")}</Link></div>}
    </AuthShell>
  );
}
