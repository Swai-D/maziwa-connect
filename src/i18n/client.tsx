"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { createTFromDict, type Dict, type Locale, type TFn } from "./index";

type Ctx = { locale: Locale; t: TFn };
const I18nCtx = createContext<Ctx | null>(null);

export function I18nProvider({ locale, dict, children }: { locale: Locale; dict: Dict; children: ReactNode }) {
  const value = useMemo(() => ({ locale, t: createTFromDict(dict) }), [locale, dict]);
  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

function useI18n(): Ctx {
  const ctx = useContext(I18nCtx);
  if (!ctx) throw new Error("useT must be used inside <I18nProvider>");
  return ctx;
}

export const useT = (): TFn => useI18n().t;
export const useLocale = (): Locale => useI18n().locale;
