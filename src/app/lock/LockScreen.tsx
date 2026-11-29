"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import AuthShell from "@/components/auth/AuthShell";
import { useT } from "@/i18n/client";
import LanguageSwitcher from "@/i18n/LanguageSwitcher";
import { login, type LoginState } from "../login/actions";
import { initials } from "@/lib/ui/format";

type Locked = { name: string; email: string; next?: string };

/** Shown after the screen is locked (idle for 15 minutes, or "Lock screen" in the user menu).
 *  The person only types the password; "Not you?" goes to the normal sign-in. */
export default function LockScreen() {
  const t = useT();
  const router = useRouter();
  const [user, setUser] = useState<Locked | null>(null);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("mc.lock.user");
      const parsed = raw ? (JSON.parse(raw) as Locked) : null;
      if (parsed?.email && parsed?.name) setUser(parsed);
      else router.replace("/login");
    } catch {
      router.replace("/login");
    }
  }, [router]);

  if (!user) return null;

  return (
    <AuthShell>
      <div className="text-center">
        <h5 className="mb-0">{t("lock.title")}</h5>
        <p className="text-muted mt-2">{t("lock.hint")}</p>
      </div>
      <div className="user-thumb text-center mb-4 mt-4 pt-2">
        <div
          className="rounded-circle d-inline-flex align-items-center justify-content-center bg-primary-subtle text-primary fw-semibold"
          style={{ width: 80, height: 80, fontSize: 26 }}
        >
          {initials(user.name)}
        </div>
        <h5 className="font-size-15 mt-3 mb-1">{user.name}</h5>
        <small className="text-muted">{user.email}</small>
      </div>
      {/* The email is fixed to the locked user; the field is hidden and pre-filled. */}
      <LockedLogin user={user} />
      <div className="mt-4 text-center">
        <span className="text-muted">{t("lock.notYou")} </span>
        <Link
          href="/login"
          className="text-primary fw-semibold"
          onClick={() => {
            try {
              sessionStorage.removeItem("mc.lock.user");
            } catch {}
          }}
        >
          {t("lock.otherUser")}
        </Link>
      </div>
      <div className="text-center mt-3">
        <LanguageSwitcher />
      </div>
    </AuthShell>
  );
}

function LockedLogin({ user }: { user: Locked }) {
  const t = useT();
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  const [typed, setTyped] = useState(false);
  const [show, setShow] = useState(false);
  return (
    <form action={action} onSubmit={() => setTyped(false)} noValidate>
      <input type="hidden" name="email" value={user.email} />
      {user.next && <input type="hidden" name="next" value={user.next} />}
      <div className="form-floating form-floating-custom mb-4 auth-pass-inputgroup">
        <input
          id="lock-pw"
          name="password"
          type={show ? "text" : "password"}
          className="form-control pe-5"
          placeholder={t("login.password")}
          autoComplete="current-password"
          autoFocus
          required
          onChange={() => setTyped(true)}
        />
        <button
          type="button"
          className="btn btn-link position-absolute h-100 end-0 top-0"
          tabIndex={-1}
          title={t("login.showHide")}
          onClick={() => setShow((s) => !s)}
        >
          <i className={`bx ${show ? "bx-hide" : "bx-show"} font-size-18 text-muted`} />
        </button>
        <label htmlFor="lock-pw">{t("login.password")}</label>
        <div className="form-floating-icon">
          <i className="bx bx-lock-alt" />
        </div>
      </div>
      <div className="text-danger small mb-2" role="alert" aria-live="polite">
        {typed ? undefined : state.error}
      </div>
      <div className="mb-3 mt-4">
        <button type="submit" className="btn btn-primary w-100 waves-effect waves-light" disabled={pending}>
          {pending ? t("lock.unlocking") : t("lock.unlock")}
        </button>
      </div>
    </form>
  );
}
