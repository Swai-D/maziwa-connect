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
    <form className="mt-4 pt-2" action={action} onSubmit={() => setTyped(false)} noValidate>
      {next && <input type="hidden" name="next" value={next} />}

      <div className="form-floating form-floating-custom mb-4">
        <input
          id="em"
          name="email"
          type="email"
          className="form-control"
          placeholder={t("login.email")}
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
        <label htmlFor="em">{t("login.email")}</label>
        <div className="form-floating-icon">
          <i className="bx bx-user" />
        </div>
      </div>

      <div className="form-floating form-floating-custom mb-4 auth-pass-inputgroup">
        <input
          id="pw"
          ref={pw}
          name="password"
          type={show ? "text" : "password"}
          className="form-control pe-5"
          placeholder={t("login.password")}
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
          className="btn btn-link position-absolute h-100 end-0 top-0"
          tabIndex={-1}
          title={t("login.showHide")}
          onClick={() => setShow((s) => !s)}
        >
          <i className={`bx ${show ? "bx-hide" : "bx-show"} font-size-18 text-muted`} />
        </button>
        <label htmlFor="pw">{t("login.password")}</label>
        <div className="form-floating-icon">
          <i className="bx bx-lock-alt" />
        </div>
      </div>

      <div className="text-danger mb-2" role="alert" aria-live="polite">
        {error}
      </div>
      <div className="mb-3">
        <button
          type="submit"
          className="btn btn-primary w-100 waves-effect waves-light"
          disabled={pending}
        >
          {pending ? t("login.signingIn") : t("login.signIn")}
        </button>
      </div>
    </form>
  );
}
