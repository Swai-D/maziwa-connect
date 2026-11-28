"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/guard";
import { LANG_COOKIE, isLocale } from "./index";

/** Remember the language in a cookie (works before login) and, if signed in, on the user. */
export async function setLanguage(locale: string): Promise<void> {
  if (!isLocale(locale)) return;
  const jar = await cookies();
  jar.set(LANG_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  const session = await getSession();
  if (session) {
    try {
      await db.user.update({ where: { id: session.userId }, data: { locale } });
    } catch (e) {
      console.error("Could not save the language on the user:", e); // the cookie is enough to carry on
    }
  }
  revalidatePath("/", "layout");
}
