import LoginForm from "./LoginForm";

export const metadata = { title: "Sign in · Maziwa Connect" };

export default function LoginPage() {
  return (
    <div className="login-bg d-flex align-items-center justify-content-center min-vh-100 p-3">
      <div className="card" style={{ width: "100%", maxWidth: 400 }}>
        <div className="card-body p-4">
          <div className="text-center mb-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/images/logo-sm.svg" alt="" height={36} />
            <h4 className="mt-2">Maziwa Connect</h4>
            <p className="text-muted mb-0">Sign in to your collection center</p>
          </div>
          <LoginForm />
        </div>
      </div>
    </div>
  );
}
