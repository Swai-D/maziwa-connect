"use client";

import { useEffect, useState } from "react";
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

/** The testimonial carousel on the video panel. It rotates itself, but the avatars can be clicked. */
export default function AuthShowcase() {
  const t = useT();
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setActive((i) => (i + 1) % SLIDES.length), 7000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div id="reviewcarouselIndicators" className="carousel slide auth-showcase">
      <div className="carousel-indicators auth-carousel carousel-indicators-rounded justify-content-center mb-0">
        {SLIDES.map((s, i) => (
          <button
            key={s.name}
            type="button"
            className={i === active ? "active" : ""}
            aria-label={s.name}
            aria-current={i === active ? "true" : undefined}
            onClick={() => setActive(i)}
          >
            <span
              className="avatar-md rounded-circle d-flex align-items-center justify-content-center bg-primary-subtle text-primary fw-semibold"
              style={{ width: 44, height: 44 }}
              aria-hidden="true"
            >
              {s.name.split(" ").map((part) => part[0]).join("")}
            </span>
          </button>
        ))}
      </div>
      <div className="carousel-inner">
        {SLIDES.map((s, i) => (
          <div key={s.name} className={`carousel-item ${i === active ? "active" : ""}`}>
            <div className="testi-contain text-center text-white">
              <i className="bx bxs-quote-alt-left text-success display-6" />
              <h4 className="mt-4 fw-medium lh-base text-white">“{t(s.quote)}”</h4>
              <div className="mt-4 pt-1 pb-5 mb-5">
                <h5 className="font-size-16 text-white">{s.name}</h5>
                <p className="mb-0 text-white-50">{t(s.role)}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
