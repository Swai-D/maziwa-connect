"use client";

import { useRouter } from "next/navigation";
import { Pager } from "@/components/ui/Controls";

export default function FarmersPager({ page, size, total, q }: { page: number; size: number; total: number; q: string }) {
  const router = useRouter();
  return (
    <Pager
      page={page}
      size={size}
      total={total}
      onPage={(p) => router.push(`/farmers?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`)}
    />
  );
}
