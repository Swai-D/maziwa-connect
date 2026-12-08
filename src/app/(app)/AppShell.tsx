"use client";

import { guideForPath } from "@/lib/help/guide";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { logout, lockSession } from "../login/actions";
import { useT } from "@/i18n/client";
import LanguageSwitcher from "@/i18n/LanguageSwitcher";
import { useDropdown } from "@/components/ui/useDropdown";
import { initials } from "@/lib/ui/format";
import IdleLock, { rememberUser } from "./IdleLock";
import NavSearch from "./NavSearch";

export type ShellNavItem = { href: string; label: string; icon: string };
export type NotificationItem = { id: string; text: string; href: string; when: string; unread: boolean };

function Logo() {
  return (
    <>
      <span className="logo-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/assets/images/cow-logo.gif" alt="Agrismart" height={30} />
      </span>
      <span className="logo-lg">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/assets/images/cow-logo.gif" alt="" height={24} /> <span className="logo-txt">Agrismart</span>
      </span>
    </>
  );
}

export default function AppShell({
  nav,
  userName,
  userEmail,
  roleLabel,
  notifications = [],
  children,
}: {
  nav: ShellNavItem[];
  userName: string;
  userEmail: string;
  roleLabel: string;
  notifications?: NotificationItem[];
  children: ReactNode;
}) {
  const t = useT();
  const pathname = usePathname();
  const helpTo = guideForPath(pathname);
  const user = useDropdown();
  const bell = useDropdown();
  const unread = notifications.filter((n) => n.unread).length;

  // After every navigation: close the mobile menu and fold the sidebar back to the icon rail.
  useEffect(() => {
    document.body.classList.remove("sidebar-enable");
    document.body.setAttribute("data-sidebar-size", "sm");
    user.setOpen(false);
    bell.setOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  function toggleSidebar() {
    const body = document.body;
    body.classList.toggle("sidebar-enable");
    if (window.innerWidth >= 992) {
      body.setAttribute("data-sidebar-size", body.getAttribute("data-sidebar-size") === "sm" ? "lg" : "sm");
    }
  }

  return (
    <div id="layout-wrapper">
      <IdleLock user={{ name: userName, email: userEmail }} />
      <header id="page-topbar">
        <div className="navbar-header">
          <div className="d-flex">
            <div className="navbar-brand-box">
              <Link href="/" className="logo logo-dark">
                <Logo />
              </Link>
              <Link href="/" className="logo logo-light">
                <Logo />
              </Link>
            </div>
            <button type="button" className="btn btn-sm px-3 font-size-16 header-item" onClick={toggleSidebar} aria-label={t("topbar.toggleMenu")}>
              <i className="bx bx-menu" />
            </button>
            <NavSearch nav={nav} />
          </div>

          <div className="d-flex align-items-center">
            <div className="me-2 d-none d-sm-block">
              <LanguageSwitcher variant="menu" />
            </div>
            <Link href={`/help${helpTo ? "/" + helpTo : ""}`} className="btn header-item" title={t("topbar.help")} aria-label={t("topbar.help")}>
              <i className="bx bx-help-circle font-size-22" />
            </Link>
            <div ref={bell.ref} className={`dropdown d-inline-block ${bell.open ? "show" : ""}`}>
              <button type="button" className="btn header-item position-relative" title={t("topbar.notifications")} aria-label={t("topbar.notifications")} aria-expanded={bell.open} onClick={() => bell.setOpen((o) => !o)}>
                <i className="bx bx-bell font-size-22" />
                {unread > 0 && (
                  <span className="badge bg-danger rounded-pill position-absolute" style={{ top: 14, right: 6, fontSize: 10 }}>
                    {unread}
                  </span>
                )}
              </button>
              <div className={`dropdown-menu dropdown-menu-end notif-menu ${bell.open ? "show" : ""}`} style={{ minWidth: 330 }}>
                <h6 className="dropdown-header d-flex justify-content-between align-items-center">
                  {t("topbar.notifications")} {unread > 0 && <span className="badge bg-primary-subtle text-primary">{unread}</span>}
                </h6>
                <div style={{ maxHeight: 360, overflow: "auto" }}>
                  {notifications.length ? (
                    notifications.map((n) => (
                      <Link key={n.id} href={n.href} className={`dropdown-item${n.unread ? " notif-unread" : ""}`}>
                        <div>{n.text}</div>
                        <small className="text-muted">{n.when}</small>
                      </Link>
                    ))
                  ) : (
                    <div className="px-3 py-2 text-muted small">{t("topbar.noNotifications")}</div>
                  )}
                </div>
              </div>
            </div>

            <div ref={user.ref} className={`dropdown d-inline-block ${user.open ? "show" : ""}`}>
              <button type="button" className="btn header-item bg-light-subtle border-start border-end d-flex align-items-center" aria-expanded={user.open} onClick={() => user.setOpen((o) => !o)}>
                <span className="header-profile-user hdr-avatar rounded-circle d-inline-flex align-items-center justify-content-center flex-shrink-0" aria-hidden="true">
                  {initials(userName)}
                </span>
                <span className="d-none d-xl-inline-block ms-2 fw-medium">{userName}</span>
                <i className="mdi mdi-chevron-down d-none d-xl-inline-block ms-1" />
              </button>
              <div className={`dropdown-menu dropdown-menu-end ${user.open ? "show" : ""}`}>
                <span className="dropdown-item-text text-muted">{roleLabel}</span>
                <form
                  action={lockSession}
                  onSubmit={() => rememberUser({ name: userName, email: userEmail }, pathname)}
                >
                  <button type="submit" className="dropdown-item">
                    <i className="mdi mdi-lock font-size-16 align-middle me-1" /> {t("topbar.lockScreen")}
                  </button>
                </form>
                <Link href="/account/password" className="dropdown-item">
                  <i className="mdi mdi-key-variant font-size-16 align-middle me-1" /> {t("topbar.account")}
                </Link>
                <Link href="/account/security" className="dropdown-item">
                  <i className="mdi mdi-shield-lock-outline font-size-16 align-middle me-1" /> {t("topbar.security")}
                </Link>
                <div className="dropdown-divider" />
                <form action={logout}>
                  <button type="submit" className="dropdown-item">
                    <i className="mdi mdi-logout font-size-16 align-middle me-1" /> {t("topbar.signOut")}
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="vertical-menu">
        <div className="h-100" style={{ overflowY: "auto" }}>
          <div id="sidebar-menu">
            <ul className="metismenu list-unstyled" id="side-menu">
              <li className="menu-title">{t("nav.menu")}</li>
              {nav.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <li key={item.href} className={active ? "mm-active" : undefined}>
                    <Link href={item.href} className={active ? "active" : undefined}>
                      <i className={`bx ${item.icon}`} />
                      <span>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>

      <div className="main-content">
        <div className="page-content">
          <div className="container-fluid">{children}</div>
        </div>
        <footer className="footer">
          <div className="container-fluid">
            <div className="row">
              <div className="col-sm-6">{t("footer.copyright", { year: new Date().getFullYear() })}</div>
              <div className="col-sm-6">
                <div className="text-sm-end d-none d-sm-block">
                  <Link href="/privacy" className="me-3">{t("footer.privacy")}</Link>
                  <Link href="/terms" className="me-3">{t("footer.terms")}</Link>
                  {t("footer.tagline")}
                </div>
              </div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
