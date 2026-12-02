import AuthShell from "@/components/auth/AuthShell";
import LanguageSwitcher from "@/i18n/LanguageSwitcher";
import { getT } from "@/i18n/server";
import LoginForm from "./LoginForm";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: `${t("login.pageTitle")} · Agrismart` };
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ suspended?: string; expired?: string }> }) {
  const { t } = await getT();
  const sp = await searchParams;
  return (
    <AuthShell headerRight={<LanguageSwitcher />}>
      <h1 className="auth-title">{t("login.welcome")}</h1>
      <p className="auth-sub">{t("login.subtitle")}</p>
      {sp.suspended !== undefined ? (
        <div className="alert alert-warning mt-3" role="alert">{t("login.suspended")}</div>
      ) : sp.expired !== undefined ? (
        <div className="alert alert-info mt-3" role="alert">{t("login.expiredNotice")}</div>
      ) : null}
      <LoginForm />
      <p className="auth-help">{t("login.help")}</p>
    </AuthShell>
  );
}
