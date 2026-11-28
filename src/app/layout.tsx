import type { Metadata } from "next";
import type { ReactNode } from "react";
import { FeedbackProvider } from "@/components/ui/Feedback";
import { dictionaries } from "@/i18n";
import { I18nProvider } from "@/i18n/client";
import { getLocale } from "@/i18n/server";

export const metadata: Metadata = {
  title: "Maziwa Connect",
  description:
    "Milk collection-center platform: quality grading, price approval, bank payments and farmer records.",
  icons: { icon: "/assets/images/favicon.ico" },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale}>
      <head>
        <link href="/assets/css/bootstrap.min.css" rel="stylesheet" />
        <link href="/assets/css/icons.min.css" rel="stylesheet" />
        <link href="/assets/css/app.min.css" rel="stylesheet" />
        <link href="/assets/css/theme.css" rel="stylesheet" />
      </head>
      <body data-topbar="dark" data-sidebar-size="sm">
        <I18nProvider locale={locale} dict={dictionaries[locale]}>
          <FeedbackProvider>{children}</FeedbackProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
