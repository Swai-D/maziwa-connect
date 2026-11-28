import { z } from "zod";

/** Grading engine. Pure functions only: no database, no AI. The same code runs in the browser
 *  (live preview) and on the server (the authoritative result that gets saved). The rules are
 *  data (GradingProfile.rules), so they can change after TDB confirms them without a release. */

export const GRADES = ["GRADE_1", "GRADE_2", "GRADE_3", "GRADE_4"] as const;
export type Grade = (typeof GRADES)[number];
const BAND_GRADES = ["GRADE_1", "GRADE_2", "GRADE_3"] as const; // grade 4 = fits none of them

const keySchema = z.string().regex(/^[a-z][a-zA-Z0-9]*$/);

const numberCond = z
  .object({ min: z.number().optional(), max: z.number().optional() })
  .refine((c) => c.min !== undefined || c.max !== undefined, "a band needs min or max")
  .refine((c) => c.min === undefined || c.max === undefined || c.min <= c.max, "min is above max");
const choiceCond = z.object({ allowed: z.array(z.string()).min(1) });

const bands = <T extends z.ZodTypeAny>(cond: T) =>
  z
    .object({ GRADE_1: cond.optional(), GRADE_2: cond.optional(), GRADE_3: cond.optional() })
    .refine((b) => Object.values(b).some(Boolean), "define at least one grade band");

const numberParam = z.object({
  key: keySchema,
  type: z.literal("number"),
  unit: z.string().optional(),
  required: z.boolean(),
  /** Sanity limits for what can be typed (catches 36 instead of 3.6). Not a grading band. */
  range: z.object({ min: z.number(), max: z.number() }),
  grades: bands(numberCond),
});
const choiceParam = z.object({
  key: keySchema,
  type: z.literal("choice"),
  required: z.boolean(),
  options: z.array(z.string()).min(2),
  grades: bands(choiceCond),
});

export const rulesSchema = z
  .object({ parameters: z.array(z.discriminatedUnion("type", [numberParam, choiceParam])).min(1) })
  .refine((r) => new Set(r.parameters.map((p) => p.key)).size === r.parameters.length, "duplicate parameter key");

export type GradingRules = z.infer<typeof rulesSchema>;
export type Parameter = GradingRules["parameters"][number];
export type Reading = number | string;
export type Readings = Record<string, Reading>;

/** Throws a readable error if stored rules are malformed (never grade with broken rules). */
export function parseRules(json: unknown): GradingRules {
  const r = rulesSchema.safeParse(json);
  if (!r.success) throw new Error(`Invalid grading rules: ${r.error.issues[0]?.message ?? "unknown"}`);
  return r.data;
}

export type ReadingError = "required" | "invalid" | "range" | "option";

/** Turn what was typed into clean readings. Accepts "3,6" as well as "3.6". Blank optional tests are skipped. */
export function parseReadings(
  rules: GradingRules,
  raw: Record<string, string | number | null | undefined>,
): { ok: true; readings: Readings } | { ok: false; errors: Record<string, ReadingError> } {
  const readings: Readings = {};
  const errors: Record<string, ReadingError> = {};
  for (const p of rules.parameters) {
    const v = raw[p.key];
    const text = typeof v === "number" ? String(v) : (v ?? "").trim();
    if (text === "") {
      if (p.required) errors[p.key] = "required";
      continue;
    }
    if (p.type === "number") {
      const n = Number(text.replace(",", "."));
      if (!/^-?\d+([.,]\d+)?$/.test(text) || !Number.isFinite(n)) errors[p.key] = "invalid";
      else if (n < p.range.min || n > p.range.max) errors[p.key] = "range";
      else readings[p.key] = n;
    } else if (p.options.includes(text)) readings[p.key] = text;
    else errors[p.key] = "option";
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, readings };
}

function gradeOf(p: Parameter, value: Reading): Grade {
  for (const g of BAND_GRADES) {
    const band = p.grades[g];
    if (!band) continue;
    if (p.type === "number") {
      const b = band as { min?: number; max?: number };
      const n = value as number;
      if ((b.min === undefined || n >= b.min) && (b.max === undefined || n <= b.max)) return g;
    } else if ((band as { allowed: string[] }).allowed.includes(value as string)) return g;
  }
  return "GRADE_4";
}

export type Assessment = { key: string; value: Reading; grade: Grade };
export type GradeResult = {
  grade: Grade;
  /** Grade 4 is not accepted for processing. */
  accepted: boolean;
  assessment: Assessment[];
  /** The tests that set the final grade (the worst ones). */
  limiting: string[];
};

/** The delivery gets the WORST grade of any test it was given. */
export function gradeMilk(rules: GradingRules, readings: Readings): GradeResult {
  const assessment: Assessment[] = [];
  for (const p of rules.parameters) {
    const value = readings[p.key];
    if (value === undefined) {
      if (p.required) throw new Error(`Missing required reading: ${p.key}`);
      continue;
    }
    assessment.push({ key: p.key, value, grade: gradeOf(p, value) });
  }
  const worst = assessment.reduce((w, a) => Math.max(w, GRADES.indexOf(a.grade)), 0);
  const grade = GRADES[worst];
  return {
    grade,
    accepted: grade !== "GRADE_4",
    assessment,
    limiting: assessment.filter((a) => a.grade === grade).map((a) => a.key),
  };
}
