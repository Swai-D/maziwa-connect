import type { Key, TFn } from "@/i18n";
import type { Parameter } from "./engine";

/** A test's name in the reader's language; an unknown test shows its own key. */
export function paramLabel(t: TFn, key: string): string {
  const label = t(`grading.param.${key}` as Key);
  return label.startsWith("grading.param.") ? key : label;
}

export function optionLabel(t: TFn, value: string): string {
  const label = t(`grading.opt.${value}` as Key);
  return label.startsWith("grading.opt.") ? value : label;
}

/** "≥ 3.5", "≤ 10", "1.027–1.032" or "Negative / Normal": what a grade band asks of a test. */
export function bandText(t: TFn, p: Parameter, grade: "GRADE_1" | "GRADE_2" | "GRADE_3"): string {
  const band = p.grades?.[grade];
  if (!band) return "—";
  if (p.type === "choice") return (band as { allowed: string[] }).allowed.map((v) => optionLabel(t, v)).join(" / ");
  const fmt = (n: number) => {
    const d = p.decimals;
    return d === undefined ? String(n) : n.toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d });
  };
  const { min, max } = band as { min?: number; max?: number };
  if (min !== undefined && max !== undefined) return `${fmt(min)}–${fmt(max)}`;
  if (min !== undefined) return `≥ ${fmt(min)}`;
  if (max !== undefined) return `≤ ${fmt(max)}`;
  return "—";
}

/** Show a stored reading: numbers with their unit, choices translated. */
export function readingText(t: TFn, p: Parameter | undefined, value: number | string): string {
  if (typeof value === "string") return optionLabel(t, value);
  return `${value}${p && p.type === "number" && p.unit ? ` ${p.unit}` : ""}`;
}
