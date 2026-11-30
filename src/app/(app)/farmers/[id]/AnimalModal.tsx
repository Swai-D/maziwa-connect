"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/Feedback";
import Modal from "@/components/ui/Modal";
import type { Key } from "@/i18n";
import { useT } from "@/i18n/client";
import { saveAnimal } from "@/lib/herd/actions";
import { BREEDS, SEXES, STATUSES, type AnimalView } from "@/lib/herd/core";
import type { FieldErrors } from "@/lib/herd/schema";

/** A button that opens the add form, or the edit form when `animal` is given. */
export default function AnimalModal({ farmerId, animal }: { farmerId: string; animal?: AnimalView }) {
  const t = useT();
  const toast = useToast();
  const router = useRouter();
  const editing = Boolean(animal);

  const blank = {
    tag: animal?.tag ?? "",
    sex: (animal?.sex ?? "FEMALE") as AnimalView["sex"],
    breed: animal?.breed ?? "",
    birthDate: animal?.birthDate ?? "",
    lastVaccinatedAt: animal?.lastVaccinatedAt ?? "",
    status: (animal?.status ?? "ACTIVE") as AnimalView["status"],
  };
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [fields, setFields] = useState<FieldErrors>({});
  const [error, setError] = useState<string>();

  const set = <K extends keyof typeof blank>(k: K, v: (typeof blank)[K]) => setForm((f) => ({ ...f, [k]: v }));

  function openIt() {
    setForm(blank);
    setFields({});
    setError(undefined);
    setOpen(true);
  }

  async function submit() {
    setBusy(true);
    setError(undefined);
    try {
      const res = await saveAnimal({ ...form, id: animal?.id, farmerId, breed: form.breed || null, birthDate: form.birthDate || null, lastVaccinatedAt: form.lastVaccinatedAt || null });
      if (res.ok) {
        toast(res.created ? t("herd.created") : t("herd.saved"));
        setOpen(false);
        router.refresh();
      } else {
        setFields(res.fields ?? {});
        if (res.error) setError(t(res.error));
      }
    } catch {
      setError(t("herd.err.server"));
    } finally {
      setBusy(false);
    }
  }

  const invalid = (k: keyof FieldErrors) => (fields[k] ? " is-invalid" : "");
  const msg = (k: keyof FieldErrors) => fields[k] && <div className="invalid-feedback d-block">{t(fields[k]!)}</div>;
  const id = animal?.id ?? "new";

  return (
    <>
      <button type="button" className={editing ? "btn btn-sm btn-light" : "btn btn-primary btn-sm"} onClick={openIt}>
        <i className={`bx ${editing ? "bx-edit" : "bx-plus"} me-1`} />
        {editing ? t("herd.edit") : t("herd.add")}
      </button>
      <Modal open={open} title={editing ? t("herd.editTitle") : t("herd.addTitle")} onClose={() => setOpen(false)} onOk={submit} busy={busy} error={error}>
        <div className="mb-3">
          <label className="form-label" htmlFor={`an-tag-${id}`}>{t("herd.field.tag")}</label>
          <input id={`an-tag-${id}`} className={`form-control${invalid("tag")}`} value={form.tag} maxLength={20} autoFocus onChange={(e) => set("tag", e.target.value)} />
          {msg("tag")}
        </div>
        <div className="row">
          <div className="col-sm-6 mb-3">
            <label className="form-label" htmlFor={`an-sex-${id}`}>{t("herd.field.sex")}</label>
            <select id={`an-sex-${id}`} className="form-select" value={form.sex} onChange={(e) => set("sex", e.target.value as AnimalView["sex"])}>
              {SEXES.map((s) => (
                <option key={s} value={s}>{t(`herd.sex.${s}` as Key)}</option>
              ))}
            </select>
          </div>
          <div className="col-sm-6 mb-3">
            <label className="form-label" htmlFor={`an-breed-${id}`}>{t("herd.field.breed")}</label>
            <select id={`an-breed-${id}`} className="form-select" value={form.breed} onChange={(e) => set("breed", e.target.value)}>
              <option value="">{t("herd.breed.unknown")}</option>
              {BREEDS.map((b) => (
                <option key={b} value={b}>{t(`herd.breed.${b}` as Key)}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="row">
          <div className="col-sm-6 mb-3">
            <label className="form-label" htmlFor={`an-born-${id}`}>{t("herd.field.birthDate")}</label>
            <input id={`an-born-${id}`} type="date" className={`form-control${invalid("birthDate")}`} value={form.birthDate} onChange={(e) => set("birthDate", e.target.value)} />
            {msg("birthDate") || <div className="form-text">{t("herd.hint.date")}</div>}
          </div>
          <div className="col-sm-6 mb-3">
            <label className="form-label" htmlFor={`an-vax-${id}`}>{t("herd.field.lastVaccinatedAt")}</label>
            <input id={`an-vax-${id}`} type="date" className={`form-control${invalid("lastVaccinatedAt")}`} value={form.lastVaccinatedAt} onChange={(e) => set("lastVaccinatedAt", e.target.value)} />
            {msg("lastVaccinatedAt") || <div className="form-text">{t("herd.hint.date")}</div>}
          </div>
        </div>
        {editing && (
          <div className="mb-1">
            <label className="form-label" htmlFor={`an-status-${id}`}>{t("herd.field.status")}</label>
            <select id={`an-status-${id}`} className="form-select" value={form.status} onChange={(e) => set("status", e.target.value as AnimalView["status"])}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{t(`herd.status.${s}` as Key)}</option>
              ))}
            </select>
          </div>
        )}
      </Modal>
    </>
  );
}
