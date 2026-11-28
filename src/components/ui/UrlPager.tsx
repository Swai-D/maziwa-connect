"use client";

import { useRouter } from "next/navigation";
import { Pager } from "./Controls";

/** Pager for server-rendered lists: moving pages changes ?page= and keeps the other filters. */
export default function UrlPager({
  path,
  page,
  size,
  total,
  q = "",
  extra = {},
}: {
  path: string;
  page: number;
  size: number;
  total: number;
  q?: string;
  extra?: Record<string, string>;
}) {
  const router = useRouter();
  const go = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    for (const [k, v] of Object.entries(extra)) if (v) params.set(k, v);
    params.set("page", String(p));
    router.push(`${path}?${params}`);
  };
  return <Pager page={page} size={size} total={total} onPage={go} />;
}
