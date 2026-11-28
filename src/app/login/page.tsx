import LanguageSwitcher from "@/i18n/LanguageSwitcher";
import { getT } from "@/i18n/server";
import LoginForm from "./LoginForm";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("login.pageTitle")} · Maziwa Connect` };
}

export default async function LoginPage() {
  const { t } = await getT();
  return (
    <div className="login-bg d-flex align-items-center justify-content-center min-vh-100 p-3">
      <div className="card" style={{ width: "100%", maxWidth: 400 }}>
        <div className="card-body p-4">
          <div className="text-center mb-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/images/logo-sm.svg" alt="" height={36} />
            <h4 className="mt-2">Maziwa Connect</h4>
            <p className="text-muted mb-0">{t("login.subtitle")}</p>
          </div>
          <LoginForm />
          <div className="text-center mt-4">
            <LanguageSwitcher />
          </div>
        </div>
      </div>
    </div>
  );
}
