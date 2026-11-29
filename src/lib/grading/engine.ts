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

const numberParam = z
  .object({
    key: keySchema,
    type: z.literal("number"),
    unit: z.string().optional(),
    required: z.boolean(),
    /** Sanity limits for what can be typed (catches 36 instead of 3.6). Not a grading band. */
    range: z
      .object({ min: z.number(), max: z.number() })
      .refine((r) => r.min <= r.max, "range min is above max"),
    /** How many decimals to show when the band is printed (e.g. density 3). Display only. */
    decimals: z.number().int().min(0).max(6).optional(),
    /** Omit for a test that is recorded but does not decide the grade (e.g. temperature). */
    grades: bands(numberCond).optional(),
  });
const choiceParam = z.object({
  key: keySchema,
  type: z.literal("choice"),
  required: z.boolean(),
  options: z.array(z.string()).min(2),
  /** Omit for a test that is recorded but does not decide the grade. */
  grades: bands(choiceCond).optional(),
});

export const rulesSchema = z
  .object({ parameters: z.array(z.discriminatedUnion("type", [numberParam, choiceParam])).min(1) })
  .superRefine((r, ctx) => {
    if (!r.parameters.some((p) => p.required && p.grades)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["parameters"],
        message: "at least one required parameter must decide the grade",
      });
    }

    r.parameters.forEach((p, index) => {
      if (!p.grades) return;

      if (p.type === "choice") {
        const allowed = BAND_GRADES.flatMap((grade) => p.grades?.[grade]?.allowed ?? []);
        if (!allowed.every((option) => p.options.includes(option))) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["parameters", index, "grades"],
            message: "grade allowed option must exist in parameter options",
          });
        }
        return;
      }

      const intervals = BAND_GRADES.flatMap((grade) => {
        const band = p.grades?.[grade];
        return band ? [{ min: band.min ?? -Infinity, max: band.max ?? Infinity }] : [];
      }).sort((a, b) => a.min - b.min);

      let coveredMax = intervals[0]?.max;
      for (const interval of intervals.slice(1)) {
        if (coveredMax !== undefined && interval.min > coveredMax) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["parameters", index, "grades"],
            message: "numeric grade bands must not leave gaps",
          });
          break;
        }
        coveredMax = Math.max(coveredMax ?? -Infinity, interval.max);
      }
    });
  })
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

function gradeOf(p: Parameter, value: Reading): Grade | null {
  if (!p.grades) return null; // record-only test: kept on the delivery, never decides the grade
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

export type Assessment = { key: string; value: Reading; grade: Grade | null };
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
  const graded = assessment.filter((a): a is Assessment & { grade: Grade } => a.grade !== null);
  if (graded.length === 0) {
    throw new Error("At least one grading parameter must have a reading to determine a grade.");
  }
  const worst = graded.reduce((w, a) => Math.max(w, GRADES.indexOf(a.grade)), 0);
  const grade = GRADES[worst];
  return {
    grade,
    accepted: grade !== "GRADE_4",
    assessment,
    limiting: assessment.filter((a) => a.grade === grade).map((a) => a.key),
  };
}
