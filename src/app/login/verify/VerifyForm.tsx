"use client";

import { useActionState } from "react";
import AuthShell from "@/components/auth/AuthShell";
import { useT } from "@/i18n/client";
import LanguageSwitcher from "@/i18n/LanguageSwitcher";
import { cancelVerify, verifyLogin, type VerifyState } from "./actions";

export default function VerifyForm() {
  const t = useT();
  const [state, action, pending] = useActionState<VerifyState, FormData>(verifyLogin, {});
  return (
    <AuthShell headerRight={<LanguageSwitcher />}>
      <div className="text-center">
        <h1 className="auth-title">{t("mfa.verifyTitle")}</h1>
        <p className="auth-sub">{t("mfa.verifyText")}</p>
      </div>
      <form action={action} className="mt-4" autoComplete="off">
        <div className="mb-3">
          <label className="form-label" htmlFor="mfa-code">{t("mfa.codeLabel")}</label>
          <input id="mfa-code" name="code" className="form-control text-center" inputMode="text" autoComplete="one-time-code" autoFocus required maxLength={20} placeholder="123456" />
        </div>
        {state.error && <div className="alert alert-danger py-2" role="alert">{state.error}</div>}
        <button type="submit" className="btn btn-primary w-100" disabled={pending}>{t("mfa.verifyButton")}</button>
      </form>
      <form action={cancelVerify} className="mt-3 text-center">
        <button type="submit" className="btn btn-link">{t("mfa.cancel")}</button>
      </form>
    </AuthShell>
  );
}
