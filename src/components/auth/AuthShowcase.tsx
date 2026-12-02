"use client";

import { Fragment, useEffect, useState } from "react";
import { useT } from "@/i18n/client";

const SLIDES = [
  {
    name: "Neema Joseph",
    quote: "login.showcase.q1",
    role: "login.showcase.r1",
  },
  {
    name: "Baraka Mushi",
    quote: "login.showcase.q2",
    role: "login.showcase.r2",
  },
  {
    name: "Amina Salehe",
    quote: "login.showcase.q3",
    role: "login.showcase.r3",
  },
] as const;

/** The user stories on the photo panel. It rotates itself, but the round initials can be clicked.
 *  All stories sit in one grid cell, so the panel keeps the height of the longest one and nothing jumps. */
export default function AuthShowcase() {
  const t = useT();
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setActive((i) => (i + 1) % SLIDES.length), 7000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <Fragment>
      <div className="auth-slides">
        {SLIDES.map((s, i) => (
          <figure key={s.name} className={`auth-slide ${i === active ? "is-active" : ""}`} aria-hidden={i === active ? undefined : true}>
            <i className="bx bxs-quote-alt-left auth-quote-mark" aria-hidden="true" />
            <blockquote className="auth-quote">“{t(s.quote)}”</blockquote>
            <figcaption className="auth-who">
              <div className="auth-who-name">{s.name}</div>
              <div className="auth-who-role">{t(s.role)}</div>
            </figcaption>
          </figure>
        ))}
      </div>
      <div className="auth-tabs" role="group" aria-label={t("login.stories")}>
        {SLIDES.map((s, i) => (
          <button
            key={s.name}
            type="button"
            className="auth-tab"
            aria-label={s.name}
            aria-current={i === active ? "true" : undefined}
            onClick={() => setActive(i)}
          >
            {s.name.split(" ").map((part) => part[0]).join("")}
          </button>
        ))}
      </div>
    </Fragment>
  );
}
