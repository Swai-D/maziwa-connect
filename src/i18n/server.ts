import { cookies, headers } from "next/headers";
import { cache } from "react";
import { getSession } from "@/lib/auth/guard";
import { LANG_COOKIE, createT, pickLocale, type Locale, type TFn } from "./index";

/** The language for this request: chosen cookie, then the user's saved language, then the browser. */
export const getLocale = cache(async (): Promise<Locale> => {
  const [jar, h, session] = await Promise.all([cookies(), headers(), getSession()]);
  return pickLocale({
    cookie: jar.get(LANG_COOKIE)?.value,
    session: session?.locale,
    acceptLanguage: h.get("accept-language"),
  });
});

export async function getT(): Promise<{ t: TFn; locale: Locale }> {
  const locale = await getLocale();
  return { t: createT(locale), locale };
}
