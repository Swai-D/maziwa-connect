"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useT } from "@/i18n/client";
import AuthShowcase from "./AuthShowcase";

const CHIPS = ["login.chips.grading", "login.chips.approval", "login.chips.bank", "login.chips.sms"] as const;

/**
 * Two-pane sign-in shell: the form on a milk-cream pane, and a green-tinted cow photo (video once it
 * loads) with short product chips and the user stories on the right. The photo is the poster while the
 * background video loads; the right pane is hidden on narrow screens so the form gets the full width.
 * `headerRight` is for the language switch, which sits opposite the logo.
 */
export default function AuthShell({ children, headerRight }: { children: ReactNode; headerRight?: ReactNode }) {
  const t = useT();

  return (
    <div className="auth-page auth-split">
      {/* Fonts for the auth screens only (React 19 hoists this into <head>). */}
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
        precedence="default"
      />
      <section className="auth-pane">
        <header className="auth-pane-top">
          <Link href="/" className="auth-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/images/cow-logo.gif" alt="" />
            <span>Agrismart</span>
          </Link>
          {headerRight}
        </header>
        <div className="auth-pane-main">
          <div className="auth-card-wrap">{children}</div>
        </div>
        <footer className="auth-pane-foot">
          {t("footer.copyright", { year: new Date().getFullYear() })}
          <span className="mx-1" aria-hidden="true">·</span>
          <Link href="/privacy">{t("footer.privacy")}</Link>
          <span className="mx-1" aria-hidden="true">·</span>
          <Link href="/terms">{t("footer.terms")}</Link>
        </footer>
      </section>

      <aside className="auth-hero">
        <video
          className="auth-hero-video"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          poster="/assets/images/cow-img-background.jpg"
          aria-hidden="true"
          tabIndex={-1}
        >
          <source src="/assets/videos/background-video-13ccd89e5f545d56.mp4" type="video/mp4" />
        </video>
        <div className="auth-hero-shade" />
        <div className="auth-deco d1" aria-hidden="true" />
        <div className="auth-deco d2" aria-hidden="true" />
        <div className="auth-hero-inner">
          <div className="auth-chips">
            {CHIPS.map((key) => (
              <span key={key} className="auth-chip">
                <i aria-hidden="true" />
                {t(key)}
              </span>
            ))}
          </div>
          <AuthShowcase />
        </div>
      </aside>
    </div>
  );
}
