"use client";

import { useActionState, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { login, type LoginState } from "./actions";

/** Email + password form shared by the sign-in page. The Enter key in the email box moves to the
 *  password box, and the error clears as soon as you type (as in BRELA Desk). */
export default function LoginForm({ next }: { next?: string }) {
  const t = useT();
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  const [show, setShow] = useState(false);
  const [typed, setTyped] = useState(false);
  const pw = useRef<HTMLInputElement>(null);
  const error = typed ? undefined : state.error;

  return (
    <form className="mt-4 pt-3" action={action} onSubmit={() => setTyped(false)} noValidate>
      {next && <input type="hidden" name="next" value={next} />}

      <div className="auth-field">
        <label className="auth-label" htmlFor="em">
          {t("login.email")}
        </label>
        <div className="auth-input">
          <i className="bx bx-envelope" aria-hidden="true" />
          <input
            id="em"
            name="email"
            type="email"
            placeholder={t("login.emailPlaceholder")}
            autoComplete="username"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="next"
            required
            onChange={() => setTyped(true)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                pw.current?.focus();
              }
            }}
          />
        </div>
      </div>

      <div className="auth-field">
        <label className="auth-label" htmlFor="pw">
          {t("login.password")}
        </label>
        <div className="auth-input">
          <i className="bx bx-lock-alt" aria-hidden="true" />
          <input
            id="pw"
            ref={pw}
            name="password"
            type={show ? "text" : "password"}
            placeholder="••••••••"
            autoComplete="current-password"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            required
            onChange={() => setTyped(true)}
          />
          <button
            type="button"
            className="auth-eye"
            title={t("login.showHide")}
            aria-label={t("login.showHide")}
            aria-pressed={show}
            onClick={() => setShow((s) => !s)}
          >
            <i className={`bx ${show ? "bx-hide" : "bx-show"}`} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="auth-error" role="alert" aria-live="polite">
        {error}
      </div>
      <button type="submit" className="btn btn-primary auth-submit" disabled={pending}>
        {pending ? t("login.signingIn") : t("login.signIn")}
        {!pending && <i className="bx bx-right-arrow-alt" aria-hidden="true" />}
      </button>
    </form>
  );
}
