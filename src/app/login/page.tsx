import LoginForm from "./LoginForm";

export const metadata = { title: "Sign in · Maziwa Connect" };

export default function LoginPage() {
  return (
    <div className="auth-page">
      <div className="container-fluid p-0">
        <div className="row g-0">
          <div className="col-xxl-3 col-lg-4 col-md-5">
            <div className="auth-full-page-content d-flex p-sm-5 p-4">
              <div className="w-100">
                <div className="d-flex flex-column h-100">
                  <div className="mb-4 mb-md-5 text-center">
                    <span className="d-block auth-logo">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/assets/images/logo-sm.svg" alt="" height={28} />{" "}
                      <span className="logo-txt">Maziwa Connect</span>
                    </span>
                  </div>
                  <div className="auth-content my-auto">
                    <div className="text-center">
                      <h5 className="mb-0">Welcome back</h5>
                      <p className="text-muted mt-2">Sign in to your collection center.</p>
                    </div>
                    <LoginForm />
                  </div>
                  <div className="mt-4 mt-md-5 text-center">
                    <p className="mb-0">© {new Date().getFullYear()} Maziwa Connect</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="col-xxl-9 col-lg-8 col-md-7">
            <div
              className="auth-bg pt-md-5 p-4 d-flex"
              style={{ backgroundImage: "url(/assets/images/auth-bg.jpg)" }}
            >
              <div className="bg-overlay" />
              <ul className="bg-bubbles">
                {Array.from({ length: 10 }).map((_, i) => (
                  <li key={i} />
                ))}
              </ul>
              <div className="row justify-content-center align-items-end">
                <div className="col-xl-7">
                  <div className="p-0 p-sm-4 px-xl-0 text-white">
                    <h4 className="text-white">From the milk can to the farmer&apos;s phone</h4>
                    <p className="mb-0 text-white-50">
                      Grade every delivery by the national rules, approve the price, pay through the
                      bank and send the farmer a receipt.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
