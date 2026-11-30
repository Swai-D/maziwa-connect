import AuthShell from "@/components/auth/AuthShell";
import LanguageSwitcher from "@/i18n/LanguageSwitcher";
import { getT } from "@/i18n/server";
import LoginForm from "./LoginForm";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("login.pageTitle")} · Maziwa Connect` };
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ suspended?: string; expired?: string }> }) {
  const { t } = await getT();
  const sp = await searchParams;
  return (
    <AuthShell>
      <div className="text-center">
        <h5 className="mb-0">{t("login.welcome")}</h5>
        <p className="text-muted mt-2">{t("login.subtitle")}</p>
      </div>
      {sp.suspended !== undefined ? (
        <div className="alert alert-warning mt-3" role="alert">{t("login.suspended")}</div>
      ) : sp.expired !== undefined ? (
        <div className="alert alert-info mt-3" role="alert">{t("login.expiredNotice")}</div>
      ) : null}
      <LoginForm />
      <div className="text-center mt-4">
        <LanguageSwitcher />
      </div>
    </AuthShell>
  );
}
