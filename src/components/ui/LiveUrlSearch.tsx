"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

export default function LiveUrlSearch({ query, placeholder }: { query: string; placeholder: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [value, setValue] = useState(query);
  const previousQuery = useRef(query);

  useEffect(() => {
    if (value.trim() === query) return;
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams();
      const term = value.trim();
      if (term) params.set("q", term);
      const search = params.toString();
      router.replace(`${pathname}${search ? `?${search}` : ""}`, { scroll: false });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [pathname, query, router, value]);

  useEffect(() => {
    if (previousQuery.current === query) return;
    previousQuery.current = query;
    setValue((current) => (current.trim() === query ? current : query));
  }, [query]);

  return (
    <form className="tp-search mb-3" role="search" onSubmit={(event) => event.preventDefault()}>
      <i className="bx bx-search" />
      <input
        type="search"
        name="q"
        className="form-control"
        value={value}
        maxLength={80}
        placeholder={placeholder}
        onChange={(event) => setValue(event.target.value)}
      />
    </form>
  );
}
