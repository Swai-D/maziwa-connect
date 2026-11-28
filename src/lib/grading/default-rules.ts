import type { GradingRules } from "./engine";

/** ILLUSTRATIVE starting rules so the system can be demonstrated end to end.
 *  These numbers are NOT the TDB regulation. Replace them once TDB confirms the current rules
 *  (see docs/PLAN.md section 3). */
export const ILLUSTRATIVE_PROFILE_NAME = "Illustrative grading (to be confirmed with TDB)";

export const ILLUSTRATIVE_RULES: GradingRules = {
  parameters: [
    { key: "temperature", type: "number", unit: "°C", required: true, range: { min: -5, max: 60 }, grades: { GRADE_1: { max: 10 }, GRADE_2: { max: 15 }, GRADE_3: { max: 25 } } },
    { key: "alcohol", type: "choice", required: true, options: ["negative", "positive"], grades: { GRADE_1: { allowed: ["negative"] }, GRADE_2: { allowed: ["negative"] }, GRADE_3: { allowed: ["negative"] } } },
    { key: "appearance", type: "choice", required: true, options: ["normal", "abnormal"], grades: { GRADE_1: { allowed: ["normal"] }, GRADE_2: { allowed: ["normal"] }, GRADE_3: { allowed: ["normal"] } } },
    { key: "fat", type: "number", unit: "%", required: false, range: { min: 0, max: 12 }, grades: { GRADE_1: { min: 3.5 }, GRADE_2: { min: 3.0 }, GRADE_3: { min: 2.5 } } },
    { key: "density", type: "number", unit: "g/ml", required: false, range: { min: 1.0, max: 1.1 }, grades: { GRADE_1: { min: 1.027, max: 1.032 }, GRADE_2: { min: 1.026, max: 1.033 }, GRADE_3: { min: 1.025, max: 1.034 } } },
    { key: "acidity", type: "number", unit: "% LA", required: false, range: { min: 0, max: 1 }, grades: { GRADE_1: { min: 0.13, max: 0.16 }, GRADE_2: { min: 0.12, max: 0.17 }, GRADE_3: { min: 0.11, max: 0.18 } } },
    { key: "ph", type: "number", required: false, range: { min: 4, max: 9 }, grades: { GRADE_1: { min: 6.5, max: 6.8 }, GRADE_2: { min: 6.4, max: 6.9 }, GRADE_3: { min: 6.3, max: 7.0 } } },
  ],
};

/** Illustrative prices per litre (TZS) for grades 1 to 3. Managers set the real ones. */
export const ILLUSTRATIVE_PRICES = { GRADE_1: 1100, GRADE_2: 1000, GRADE_3: 900 } as const;
