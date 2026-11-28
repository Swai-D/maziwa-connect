"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { LOCALES, LOCALE_NAMES } from "./index";
import { setLanguage } from "./actions";
import { useLocale, useT } from "./client";

/** Small EN | SW toggle. `variant="menu"` is for the dark topbar, "plain" for the login pages. */
export default function LanguageSwitcher({ variant = "plain" }: { variant?: "menu" | "plain" }) {
  const locale = useLocale();
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <div className={`tp-seg lang-switch ${variant === "menu" ? "lang-topbar" : ""}`} role="group" aria-label={t("topbar.language")}>
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          className={l === locale ? "on" : ""}
          disabled={pending}
          title={LOCALE_NAMES[l]}
          aria-pressed={l === locale}
          onClick={() => {
            if (l === locale) return;
            start(async () => {
              await setLanguage(l);
              router.refresh();
            });
          }}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
