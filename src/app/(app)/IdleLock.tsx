"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { lockSession } from "../login/actions";

export const LOCK_STORAGE_KEY = "mc.lock.user";
const IDLE_MS = 15 * 60 * 1000;
const EVENTS = ["pointerdown", "pointermove", "keydown", "scroll", "touchstart", "wheel"] as const;

/** Remember who was signed in so the lock screen can ask for the password only. */
export function rememberUser(user: { name: string; email: string }, next: string) {
  try {
    sessionStorage.setItem(LOCK_STORAGE_KEY, JSON.stringify({ ...user, next }));
  } catch {
    /* storage can be blocked; the lock screen then falls back to the normal sign-in */
  }
}

/** Locks the screen after 15 minutes without activity (BRELA: startIdleSession). This is a
 *  convenience for shared computers. The session itself still ends only when its cookie expires. */
export default function IdleLock({ user }: { user: { name: string; email: string } }) {
  const pathname = usePathname();
  const path = useRef(pathname);
  path.current = pathname;

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const lock = () => {
      rememberUser(user, path.current);
      void lockSession();
    };
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(lock, IDLE_MS);
    };
    EVENTS.forEach((e) => document.addEventListener(e, reset, { passive: true }));
    reset();
    return () => {
      clearTimeout(timer);
      EVENTS.forEach((e) => document.removeEventListener(e, reset));
    };
  }, [user]);

  return null;
}
