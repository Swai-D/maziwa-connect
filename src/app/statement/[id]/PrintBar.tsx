"use client";

import Link from "next/link";
import { useT } from "@/i18n/client";
import { recordStatementPrint } from "@/lib/statements/actions";

export default function PrintBar({ id, farmerId }: { id: string; farmerId: string }) {
  const t = useT();
  return (
    <div className="no-print d-flex flex-wrap gap-2 align-items-center justify-content-center py-3 bg-light border-bottom">
      <Link href={`/farmers/${farmerId}`} className="btn btn-light btn-sm">{t("statement.back")}</Link>
      <button
        className="btn btn-success btn-sm"
        onClick={async () => {
          await recordStatementPrint(id);
          window.print();
        }}
      >
        <i className="bx bx-printer me-1" />{t("statement.print")}
      </button>
    </div>
  );
}
