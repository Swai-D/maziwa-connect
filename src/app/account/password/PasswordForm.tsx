"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import AuthShell from "@/components/auth/AuthShell";
import { useT } from "@/i18n/client";
import LanguageSwitcher from "@/i18n/LanguageSwitcher";
import { changePassword, signOutOtherDevices } from "@/lib/auth/account-actions";

export default function PasswordForm({ forced, home }: { forced: boolean; home: string }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNote(null);
    start(async () => {
      const r = await changePassword(current, next, confirm);
      if (r.ok) router.replace(home);
      else setError(t(r.error));
    });
  }

  function others() {
    setError(null);
    setNote(null);
    start(async () => {
      const r = await signOutOtherDevices();
      if (r.ok) setNote(t("account.othersDone"));
      else setError(t(r.error));
    });
  }

  return (
    <AuthShell headerRight={<LanguageSwitcher />}>
      <div className="text-center">
        <h1 className="auth-title">{forced ? t("account.forcedTitle") : t("account.title")}</h1>
        <p className="auth-sub">{forced ? t("account.forcedText") : t("account.rules")}</p>
      </div>
      <form onSubmit={submit} className="mt-4" autoComplete="off">
        <div className="mb-3">
          <label className="form-label" htmlFor="pw-current">{t("account.current")}</label>
          <input id="pw-current" type="password" className="form-control" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required />
        </div>
        <div className="mb-3">
          <label className="form-label" htmlFor="pw-new">{t("account.new")}</label>
          <input id="pw-new" type="password" className="form-control" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" required />
          <div className="form-text">{t("account.rules")}</div>
        </div>
        <div className="mb-3">
          <label className="form-label" htmlFor="pw-confirm">{t("account.confirm")}</label>
          <input id="pw-confirm" type="password" className="form-control" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
        </div>
        {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
        {note && <div className="alert alert-success py-2" role="status">{note}</div>}
        <button type="submit" className="btn btn-primary w-100" disabled={pending}>{t("account.save")}</button>
      </form>
      {!forced && (
        <div className="mt-4 pt-3 border-top">
          <h6>{t("account.otherDevices")}</h6>
          <p className="text-muted dx-s">{t("account.otherDevicesText")}</p>
          <button type="button" className="btn btn-light w-100" onClick={others} disabled={pending}>{t("account.signOutOthers")}</button>
          <div className="mt-3 text-center">
            <Link href={home}>{t("account.back")}</Link>
          </div>
        </div>
      )}
    </AuthShell>
  );
}
