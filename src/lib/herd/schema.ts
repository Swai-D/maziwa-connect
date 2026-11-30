import { z } from "zod";
import type { Key } from "@/i18n";
import { BREEDS, SEXES, STATUSES } from "./core";

export const ERR = {
  tag: "herd.err.tag",
  tagTaken: "herd.err.tagTaken",
  birthDate: "herd.err.birthDate",
  vaccDate: "herd.err.vaccDate",
  notFound: "herd.err.notFound",
  server: "herd.err.server",
} as const satisfies Record<string, Key>;

export type FieldErrors = Partial<Record<"tag" | "birthDate" | "lastVaccinatedAt", Key>>;

export type AnimalInput = {
  tag: string;
  sex: (typeof SEXES)[number];
  breed: string | null;
  birthDate: string | null;
  status: (typeof STATUSES)[number];
  lastVaccinatedAt: string | null;
};

const shape = z.object({
  id: z.string().optional(),
  farmerId: z.string().min(1).max(60),
  tag: z.string().max(100),
  sex: z.enum(SEXES),
  breed: z.string().max(20).nullish(),
  birthDate: z.string().max(10).nullish(),
  status: z.enum(STATUSES),
  lastVaccinatedAt: z.string().max(10).nullish(),
});

export type Validated = { ok: true; id?: string; farmerId: string; data: AnimalInput } | { ok: false; fields: FieldErrors; error?: Key };

/** A real calendar day written YYYY-MM-DD, or null. */
export function parseDay(s: string | null | undefined): string | null | "bad" {
  const v = (s ?? "").trim();
  if (!v) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return "bad";
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? "bad" : v;
}

/** Check and clean what the form sent. Runs on the server; the browser is never trusted. `today` is YYYY-MM-DD in Tanzania time. */
export function validateAnimal(input: unknown, today: string): Validated {
  const parsed = shape.safeParse(input);
  if (!parsed.success) return { ok: false, fields: {}, error: ERR.server };
  const v = parsed.data;
  const fields: FieldErrors = {};

  const tag = v.tag.replace(/\s+/g, " ").trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9 _.-]{0,19}$/.test(tag)) fields.tag = ERR.tag;

  const breedRaw = (v.breed ?? "").trim().toUpperCase();
  const breed = breedRaw && (BREEDS as readonly string[]).includes(breedRaw) ? breedRaw : null;

  const born = parseDay(v.birthDate);
  const vacc = parseDay(v.lastVaccinatedAt);
  const oldest = `${Number(today.slice(0, 4)) - 30}${today.slice(4)}`;
  if (born === "bad" || (born && (born > today || born < oldest))) fields.birthDate = ERR.birthDate;
  if (vacc === "bad" || (vacc && (vacc > today || (born && born !== "bad" && vacc < born)))) fields.lastVaccinatedAt = ERR.vaccDate;

  if (Object.keys(fields).length) return { ok: false, fields };
  return {
    ok: true,
    id: v.id,
    farmerId: v.farmerId,
    data: {
      tag,
      sex: v.sex,
      breed,
      birthDate: born as string | null,
      status: v.status,
      lastVaccinatedAt: vacc as string | null,
    },
  };
}
