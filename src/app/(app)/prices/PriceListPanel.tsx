"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { GradeBadge } from "@/components/ui/Display";
import { useConfirm, useToast } from "@/components/ui/Feedback";
import Modal from "@/components/ui/Modal";
import { useLocale, useT } from "@/i18n/client";
import type { Key } from "@/i18n";
import { formatDate, formatTzs } from "@/lib/ui/format";
import { activatePriceList, deletePriceList, restoreDefaultPrices, savePriceList } from "@/lib/prices/actions";
import type { PriceListRow } from "@/lib/prices/queries";

const EDITABLE = ["GRADE_1", "GRADE_2", "GRADE_3"] as const;
type EditableGrade = (typeof EDITABLE)[number];

type Form = {
  id: string;
  name: string;
  effectiveFrom: string;
  active: boolean;
  prices: Record<EditableGrade, string>;
};

const today = () => new Date().toISOString().slice(0, 10);

function blank(active: boolean): Form {
  return { id: "", name: "", effectiveFrom: today(), active, prices: { GRADE_1: "", GRADE_2: "", GRADE_3: "" } };
}

function fromRow(row: PriceListRow): Form {
  return {
    id: row.id,
    name: row.name,
    effectiveFrom: row.effectiveFrom.slice(0, 10),
    active: row.active,
    prices: {
      GRADE_1: row.prices.GRADE_1 === null ? "" : String(row.prices.GRADE_1),
      GRADE_2: row.prices.GRADE_2 === null ? "" : String(row.prices.GRADE_2),
      GRADE_3: row.prices.GRADE_3 === null ? "" : String(row.prices.GRADE_3),
    },
  };
}

export default function PriceListPanel({ lists, canEdit, since }: { lists: PriceListRow[]; canEdit: boolean; since: string | null }) {
  const t = useT();
  const locale = useLocale();
  const toast = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function run(fn: () => Promise<{ ok: true } | { ok: false; error: Key }>, done: string, after?: () => void) {
    setBusy(true);
    setError(undefined);
    try {
      const res = await fn();
      if (res.ok) {
        toast(done);
        after?.();
        router.refresh();
      } else {
        setError(t(res.error));
        if (!form) toast(t(res.error), "error");
      }
    } catch {
      setError(t("prices.err.server"));
      if (!form) toast(t("prices.err.server"), "error");
    } finally {
      setBusy(false);
    }
  }

  function save() {
    if (!form) return;
    void run(
      () =>
        savePriceList({
          id: form.id || undefined,
          name: form.name,
          effectiveFrom: form.effectiveFrom,
          active: form.active,
          prices: form.prices,
        }),
      t("prices.saved"),
      () => setForm(null),
    );
  }

  async function remove(row: PriceListRow) {
    const yes = await confirm(t("prices.deleteConfirm", { name: row.name }), { danger: true, ok: t("prices.delete") });
    if (yes) await run(() => deletePriceList(row.id), t("prices.deleted"));
  }

  async function restoreDefaults() {
    const yes = await confirm(t("prices.restoreDefaultsConfirm"), { ok: t("prices.restoreDefaults") });
    if (yes) await run(restoreDefaultPrices, t("prices.defaultsRestored"));
  }

  const hasPrices = lists.some((row) => row.active && EDITABLE.some((g) => row.prices[g] !== null));
  const editingActive = !!form?.id && lists.some((row) => row.id === form.id && row.active);

  return (
    <div className="card dx-card">
      <div className="card-body">
        <div className="d-flex flex-wrap gap-2 justify-content-between align-items-start mb-3">
          <div>
            <h5 className="card-title mb-1">{t("prices.history")}</h5>
            <div className="text-muted dx-s">
              {since && hasPrices ? `${t("prices.since", { date: formatDate(new Date(since), locale) })}. ` : ""}
              {t("prices.historyNote")}
            </div>
          </div>
          {canEdit && (
            <div className="d-flex flex-wrap gap-2">
              <button className="btn btn-light btn-sm" disabled={busy} onClick={() => void restoreDefaults()}>
                <i className="bx bx-reset me-1" />{t("prices.restoreDefaults")}
              </button>
              <button className="btn btn-primary btn-sm" onClick={() => { setError(undefined); setForm(blank(lists.length === 0 || !lists.some((l) => l.active))); }}>
                <i className="bx bx-plus me-1" />{t("prices.add")}
              </button>
            </div>
          )}
        </div>

        {!canEdit && <div className="alert alert-info py-2 mb-3">{t("prices.editRole")}</div>}

        {lists.length === 0 ? (
          <div className="text-muted">{t("prices.noLists")}</div>
        ) : (
          <div className="table-responsive">
            <table className="table align-middle mb-0">
              <thead>
                <tr>
                  <th>{t("prices.colName")}</th>
                  <th className="d-none d-md-table-cell">{t("prices.colEffective")}</th>
                  {EDITABLE.map((g) => (
                    <th key={g} className="text-end"><GradeBadge grade={g} t={t} /></th>
                  ))}
                  <th>{t("prices.colStatus")}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {lists.map((row) => (
                  <tr key={row.id}>
                    <td className="fw-semibold">{row.name}</td>
                    <td className="d-none d-md-table-cell text-muted dx-s">{formatDate(new Date(row.effectiveFrom), locale)}</td>
                    {EDITABLE.map((g) => (
                      <td key={g} className="text-end">{row.prices[g] === null ? "—" : formatTzs(row.prices[g]!, locale)}</td>
                    ))}
                    <td>
                      <span className={`badge bg-${row.active ? "success" : "secondary"}-subtle text-${row.active ? "success" : "secondary"}`}>
                        {row.active ? t("prices.active") : t("prices.inactive")}
                      </span>
                    </td>
                    <td className="text-end">
                      {canEdit && (
                        <div className="d-flex gap-2 justify-content-end flex-wrap">
                          <button className="btn btn-sm btn-light" disabled={busy} onClick={() => { setError(undefined); setForm(fromRow(row)); }}>
                            {t("prices.edit")}
                          </button>
                          {!row.active && (
                            <>
                              <button className="btn btn-sm btn-light" disabled={busy} onClick={() => void run(() => activatePriceList(row.id), t("prices.activated"))}>
                                {t("prices.activate")}
                              </button>
                              <button className="btn btn-sm btn-light text-danger" disabled={busy} onClick={() => void remove(row)}>
                                {t("prices.delete")}
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={!!form}
        title={form?.id ? t("prices.editTitle") : t("prices.newTitle")}
        onClose={() => setForm(null)}
        onOk={save}
        busy={busy}
        error={error}
        size="lg"
      >
        {form && (
          <>
            <div className="mb-3">
              <label className="form-label" htmlFor="pl-name">{t("prices.fName")}</label>
              <input id="pl-name" className="form-control" value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="mb-3">
              <label className="form-label" htmlFor="pl-date">{t("prices.fEffective")}</label>
              <input id="pl-date" type="date" className="form-control" value={form.effectiveFrom} onChange={(e) => setForm({ ...form, effectiveFrom: e.target.value })} />
            </div>
            <div className="row">
              {EDITABLE.map((g) => (
                <div key={g} className="col-sm-4 mb-3">
                  <label className="form-label d-flex align-items-center gap-2" htmlFor={`pl-${g}`}>
                    <GradeBadge grade={g} t={t} />
                  </label>
                  <div className="input-group">
                    <input
                      id={`pl-${g}`}
                      inputMode="decimal"
                      className="form-control"
                      value={form.prices[g]}
                      onChange={(e) => setForm({ ...form, prices: { ...form.prices, [g]: e.target.value } })}
                    />
                    <span className="input-group-text">TZS</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="form-check">
              <input
                id="pl-active"
                type="checkbox"
                className="form-check-input"
                checked={editingActive || form.active}
                disabled={editingActive}
                onChange={(e) => setForm({ ...form, active: e.target.checked })}
              />
              <label className="form-check-label" htmlFor="pl-active">{t("prices.fActive")}</label>
            </div>
            {editingActive && <div className="form-text">{t("prices.fActiveNote")}</div>}
            <div className="text-muted dx-s mt-2">{t("prices.note")}</div>
          </>
        )}
      </Modal>
    </div>
  );
}
