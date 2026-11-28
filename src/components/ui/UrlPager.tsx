"use client";

import { useRouter } from "next/navigation";
import { Pager } from "./Controls";

/** Pager for server-rendered lists: moving pages changes ?page= (and keeps ?q=). */
export default function UrlPager({ path, page, size, total, q = "" }: { path: string; page: number; size: number; total: number; q?: string }) {
  const router = useRouter();
  return <Pager page={page} size={size} total={total} onPage={(p) => router.push(`${path}?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`)} />;
}
