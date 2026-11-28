import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Maziwa Connect",
  description:
    "Milk collection-center platform: quality grading, price approval, bank payments and farmer records.",
  icons: { icon: "/assets/images/favicon.ico" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link href="/assets/css/bootstrap.min.css" rel="stylesheet" />
        <link href="/assets/css/icons.min.css" rel="stylesheet" />
        <link href="/assets/css/app.min.css" rel="stylesheet" />
      </head>
      <body data-topbar="dark">{children}</body>
    </html>
  );
}
