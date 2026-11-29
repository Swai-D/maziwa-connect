import type { GradingRules } from "./engine";

/** Default grading rules for raw cow milk, following Tanzania's TDB regulations:
 *  The Dairy Industry (Raw Milk Grading and Minimum Quality and Safety Requirements)
 *  (Amendment) Regulations, 2020 (GN 534/2020), which amend GN 211/2007.
 *
 *  Grade 4 is not a set of bands: it is any milk that fits no Grade 1–3 band, and it is
 *  not accepted for processing. Fat is NOT a grading parameter; TBS TZS 626 / EAS 67 sets
 *  a minimum of 3.25% for raw cow milk, so a lower reading rejects the milk (Grade 4).
 *  Temperature is recorded for traceability but does not decide the grade.
 *
 *  Adjacent bands share their boundary values (e.g. density 1.028–1.030 for Grade 2)
 *  because the engine takes the best grade first; this keeps every in-range reading in
 *  exactly one band while preserving the official cut-off numbers. */
export const DEFAULT_PROFILE_NAME = "TDB Raw Milk Grading (GN 534/2020)";

export const DEFAULT_RULES: GradingRules = {
  parameters: [
    // Recorded for traceability only: not in the TDB grading table.
    { key: "temperature", type: "number", unit: "°C", required: false, range: { min: -5, max: 60 }, decimals: 1 },
    // APT: the alcohol strength at which the milk still tests negative decides the grade.
    {
      key: "alcohol",
      type: "choice",
      required: true,
      options: ["negative75", "negative72", "negative68", "positive68"],
      grades: {
        GRADE_1: { allowed: ["negative75"] },
        GRADE_2: { allowed: ["negative72"] },
        GRADE_3: { allowed: ["negative68"] },
      },
    },
    {
      key: "odour",
      type: "choice",
      required: true,
      options: ["normal", "slight", "bad"],
      grades: {
        GRADE_1: { allowed: ["normal"] },
        GRADE_2: { allowed: ["normal"] },
        GRADE_3: { allowed: ["slight"] },
      },
    },
    {
      key: "appearance",
      type: "choice",
      required: true,
      options: ["normal", "slight", "abnormal"],
      grades: {
        GRADE_1: { allowed: ["normal"] },
        GRADE_2: { allowed: ["normal"] },
        GRADE_3: { allowed: ["slight"] },
      },
    },
    // Density at 20 °C (lactometer). Grade 4 = 1.025 or below.
    {
      key: "density",
      type: "number",
      unit: "g/ml",
      required: true,
      range: { min: 1.0, max: 1.1 },
      decimals: 3,
      grades: {
        GRADE_1: { min: 1.030, max: 1.034 },
        GRADE_2: { min: 1.028, max: 1.030 },
        GRADE_3: { min: 1.026, max: 1.028 },
      },
    },
    {
      key: "ph",
      type: "number",
      required: false,
      range: { min: 4, max: 9 },
      decimals: 1,
      grades: {
        GRADE_1: { min: 6.6, max: 6.8 },
        GRADE_2: { min: 6.4, max: 6.6 },
        GRADE_3: { min: 6.2, max: 6.4 },
      },
    },
    {
      key: "acidity",
      type: "number",
      unit: "% LA",
      required: false,
      range: { min: 0, max: 1 },
      decimals: 2,
      grades: {
        GRADE_1: { min: 0.14, max: 0.18 },
        GRADE_2: { min: 0.18, max: 0.20 },
        GRADE_3: { min: 0.20, max: 0.22 },
      },
    },
    // Methylene blue reduction time in hours: longer is better.
    {
      key: "methyleneBlue",
      type: "number",
      unit: "h",
      required: false,
      range: { min: 0, max: 24 },
      decimals: 0,
      grades: {
        GRADE_1: { min: 5 },
        GRADE_2: { min: 3 },
        GRADE_3: { min: 1 },
      },
    },
    // Total plate count in CFU/ml: lower is better.
    {
      key: "tpc",
      type: "number",
      unit: "CFU/ml",
      required: false,
      range: { min: 0, max: 100_000_000 },
      decimals: 0,
      grades: {
        GRADE_1: { max: 200_000 },
        GRADE_2: { max: 1_000_000 },
        GRADE_3: { max: 5_000_000 },
      },
    },
    // TBS TZS 626 / EAS 67 floor: below 3.25% is not raw cow milk, so it fits no grade.
    {
      key: "fat",
      type: "number",
      unit: "%",
      required: false,
      range: { min: 0, max: 12 },
      decimals: 2,
      grades: {
        GRADE_1: { min: 3.25 },
      },
    },
  ],
};

/** Demo prices per litre (TZS) for the three payable grades. Managers set the real ones. */
export const DEFAULT_PRICES = { GRADE_1: 1100, GRADE_2: 1000, GRADE_3: 900 } as const;
