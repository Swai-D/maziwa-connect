import type { GradingRules } from "./engine";

/** The editable shape of a grading profile. Kept apart from the screen so the conversion
 *  between stored rules and form text can be tested. */

export const BAND_GRADES = ["GRADE_1", "GRADE_2", "GRADE_3"] as const;
export type BandGrade = (typeof BAND_GRADES)[number];

export type BandForm = { min: string; max: string; allowed: string[] };
export type ParamForm = {
  key: string;
  type: "number" | "choice";
  required: boolean;
  unit: string;
  rangeMin: string;
  rangeMax: string;
  decimals: string;
  options: string;
  bands: Record<BandGrade, BandForm>;
};

const emptyBand = (): BandForm => ({ min: "", max: "", allowed: [] });
const emptyBands = (): Record<BandGrade, BandForm> => ({
  GRADE_1: emptyBand(),
  GRADE_2: emptyBand(),
  GRADE_3: emptyBand(),
});

export function emptyParam(): ParamForm {
  return {
    key: "",
    type: "number",
    required: true,
    unit: "",
    rangeMin: "0",
    rangeMax: "100",
    decimals: "",
    options: "",
    bands: emptyBands(),
  };
}

export function splitOptions(text: string): string[] {
  return [...new Set(text.split(",").map((s) => s.trim()).filter(Boolean))];
}

export function toForm(rules: GradingRules | null): ParamForm[] {
  if (!rules) return [];
  return rules.parameters.map((p) => {
    const bands = emptyBands();
    for (const g of BAND_GRADES) {
      const band = p.grades?.[g];
      if (!band) continue;
      if (p.type === "number") {
        const b = band as { min?: number; max?: number };
        bands[g] = { min: b.min === undefined ? "" : String(b.min), max: b.max === undefined ? "" : String(b.max), allowed: [] };
      } else {
        bands[g] = { min: "", max: "", allowed: [...(band as { allowed: string[] }).allowed] };
      }
    }
    return {
      key: p.key,
      type: p.type,
      required: p.required,
      unit: p.type === "number" ? (p.unit ?? "") : "",
      rangeMin: p.type === "number" ? String(p.range.min) : "0",
      rangeMax: p.type === "number" ? String(p.range.max) : "100",
      decimals: p.type === "number" && p.decimals !== undefined ? String(p.decimals) : "",
      options: p.type === "choice" ? p.options.join(", ") : "",
      bands,
    };
  });
}

function bandsOf(param: ParamForm, type: "number" | "choice", options: string[] = []) {
  const out: Record<string, unknown> = {};
  for (const g of BAND_GRADES) {
    const band = param.bands[g];
    if (type === "number") {
      const min = band.min.trim();
      const max = band.max.trim();
      if (!min && !max) continue;
      out[g] = { ...(min ? { min: Number(min) } : {}), ...(max ? { max: Number(max) } : {}) };
    } else {
      const allowed = band.allowed.filter((a) => options.includes(a));
      if (allowed.length) out[g] = { allowed };
    }
  }
  return Object.keys(out).length ? out : undefined;
}

export function toRules(params: ParamForm[]): GradingRules {
  return {
    parameters: params.map((param) => {
      const key = param.key.trim();
      if (param.type === "number") {
        const p: Record<string, unknown> = {
          key,
          type: "number",
          required: param.required,
          range: { min: Number(param.rangeMin), max: Number(param.rangeMax) },
        };
        if (param.unit.trim()) p.unit = param.unit.trim();
        if (param.decimals.trim() !== "") p.decimals = Number(param.decimals);
        const grades = bandsOf(param, "number");
        if (grades) p.grades = grades;
        return p;
      }
      const options = splitOptions(param.options);
      const p: Record<string, unknown> = { key, type: "choice", required: param.required, options };
      const grades = bandsOf(param, "choice", options);
      if (grades) p.grades = grades;
      return p;
    }),
  } as GradingRules;
}
