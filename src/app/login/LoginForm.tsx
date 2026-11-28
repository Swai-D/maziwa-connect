"use client";

import { useActionState, useState } from "react";
import { login, type LoginState } from "./actions";

export default function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  const [show, setShow] = useState(false);

  return (
    <form className="mt-4 pt-2" action={action}>
      {state.error && (
        <div className="alert alert-danger py-2" role="alert">
          {state.error}
        </div>
      )}
      <div className="form-floating form-floating-custom mb-4">
        <input
          type="email"
          name="email"
          className="form-control"
          id="input-email"
          placeholder="Email"
          autoComplete="username"
          required
        />
        <label htmlFor="input-email">Email</label>
        <div className="form-floating-icon">
          <i className="bx bx-user" />
        </div>
      </div>
      <div className="form-floating form-floating-custom mb-4 auth-pass-inputgroup">
        <input
          type={show ? "text" : "password"}
          name="password"
          className="form-control pe-5"
          id="input-password"
          placeholder="Password"
          autoComplete="current-password"
          required
        />
        <button
          type="button"
          className="btn btn-link position-absolute h-100 end-0 top-0"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
        >
          <i className={`mdi ${show ? "mdi-eye-off-outline" : "mdi-eye-outline"} font-size-18 text-muted`} />
        </button>
        <label htmlFor="input-password">Password</label>
        <div className="form-floating-icon">
          <i className="bx bx-lock-alt" />
        </div>
      </div>
      <div className="mb-3">
        <button className="btn btn-primary w-100" type="submit" disabled={pending}>
          {pending ? "Signing in…" : "Log In"}
        </button>
      </div>
    </form>
  );
}
