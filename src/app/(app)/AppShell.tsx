"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { logout } from "../login/actions";

export type ShellNavItem = { href: string; label: string; icon: string };

export default function AppShell({
  nav,
  userName,
  roleLabel,
  children,
}: {
  nav: ShellNavItem[];
  userName: string;
  roleLabel: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  // Close the mobile sidebar and the user menu after navigating.
  useEffect(() => {
    document.body.classList.remove("sidebar-enable");
    setMenuOpen(false);
  }, [pathname]);

  function toggleSidebar() {
    const body = document.body;
    body.classList.toggle("sidebar-enable");
    if (window.innerWidth >= 992) {
      body.setAttribute(
        "data-sidebar-size",
        body.getAttribute("data-sidebar-size") === "sm" ? "lg" : "sm",
      );
    }
  }

  return (
    <div id="layout-wrapper">
      <header id="page-topbar">
        <div className="navbar-header">
          <div className="d-flex">
            <div className="navbar-brand-box">
              <Link href="/" className="logo logo-dark">
                <span className="logo-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/assets/images/logo-sm.svg" alt="" height={30} />
                </span>
                <span className="logo-lg">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/assets/images/logo-sm.svg" alt="" height={24} />{" "}
                  <span className="logo-txt">Maziwa</span>
                </span>
              </Link>
              <Link href="/" className="logo logo-light">
                <span className="logo-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/assets/images/logo-sm.svg" alt="" height={30} />
                </span>
                <span className="logo-lg">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/assets/images/logo-sm.svg" alt="" height={24} />{" "}
                  <span className="logo-txt">Maziwa</span>
                </span>
              </Link>
            </div>
            <button
              type="button"
              className="btn btn-sm px-3 font-size-16 header-item"
              onClick={toggleSidebar}
              aria-label="Toggle menu"
            >
              <i className="bx bx-menu" />
            </button>
          </div>

          <div className="d-flex">
            <div className={`dropdown d-inline-block ${menuOpen ? "show" : ""}`}>
              <button
                type="button"
                className="btn header-item bg-light-subtle border-start border-end"
                onClick={() => setMenuOpen((o) => !o)}
                aria-expanded={menuOpen}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="rounded-circle header-profile-user"
                  src="/assets/images/users/avatar-1.jpg"
                  alt=""
                />
                <span className="d-none d-xl-inline-block ms-1 fw-medium">{userName}</span>
                <i className="mdi mdi-chevron-down d-none d-xl-inline-block" />
              </button>
              <div className={`dropdown-menu dropdown-menu-end ${menuOpen ? "show" : ""}`}>
                <span className="dropdown-item-text text-muted font-size-12">{roleLabel}</span>
                <div className="dropdown-divider" />
                <form action={logout}>
                  <button type="submit" className="dropdown-item">
                    <i className="mdi mdi-logout font-size-16 align-middle me-1" /> Logout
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
              <li className="menu-title">Menu</li>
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
              <div className="col-sm-6">© {new Date().getFullYear()} Maziwa Connect</div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
