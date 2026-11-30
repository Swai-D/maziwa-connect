"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useT } from "@/i18n/client";
import AuthShowcase from "./AuthShowcase";

/**
 * Two-column sign-in shell copied from the original Dason auth pages in `layouts/`.
 * The cow photo is the fallback/poster while the background video loads.
 */
export default function AuthShell({ children }: { children: ReactNode }) {
  const t = useT();

  return (
    <div className="auth-page">
      <div className="container-fluid p-0">
        <div className="row g-0">
          <div className="col-xxl-3 col-lg-4 col-md-5">
            <div className="auth-full-page-content d-flex p-sm-5 p-4">
              <div className="w-100">
                <div className="d-flex flex-column h-100">
                  <div className="mb-4 mb-md-5 text-center">
                    <Link href="/" className="d-block auth-logo">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/assets/images/eating.png" alt="" height={28} />{" "}
                      <span className="logo-txt">Maziwa Connect</span>
                    </Link>
                  </div>
                  <div className="auth-content my-auto">{children}</div>
                  <div className="mt-4 mt-md-5 text-center">
                    <p className="mb-0 small text-muted">
                      {t("footer.copyright", { year: new Date().getFullYear() })}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="col-xxl-9 col-lg-8 col-md-7">
            <div className="auth-bg auth-bg-video pt-md-5 p-4 d-flex">
              <video
                className="auth-video"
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
              <div className="bg-overlay" />
              <ul className="bg-bubbles" aria-hidden="true">
                <li />
                <li />
                <li />
                <li />
                <li />
                <li />
                <li />
                <li />
                <li />
                <li />
              </ul>
              <div className="row justify-content-center align-items-end">
                <div className="col-xl-7">
                  <div className="p-0 p-sm-4 px-xl-0">
                    <AuthShowcase />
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
