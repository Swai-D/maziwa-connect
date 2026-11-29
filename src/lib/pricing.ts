/** Money maths in whole hundredths, so 12.34 L x 1,050.50 TZS never drifts by floating-point error. */
const cents = (n: number) => Math.round(n * 100);

/** Total for a delivery, rounded to the nearest 0.01 TZS. */
export function priceDelivery(litres: number, pricePerLitre: number): number {
  // (litres in 1/100) x (price in 1/100) = total in 1/10000, so divide by 100 to get hundredths.
  return Math.round((cents(litres) * cents(pricePerLitre)) / 100) / 100;
}

/** Check a price list: positive, at most 2 decimals, and a higher grade never pays less.
 *  Grade 4 is never priced (it is rejected), so it is accepted but ignored here. */
export function validatePrices(p: { GRADE_1: number; GRADE_2: number; GRADE_3: number; GRADE_4?: number | null }): "ok" | "invalid" | "order" {
  const v = [p.GRADE_1, p.GRADE_2, p.GRADE_3];
  if (v.some((x) => !Number.isFinite(x) || x <= 0 || x > 1_000_000 || Math.abs(cents(x) - x * 100) > 1e-6)) return "invalid";
  return v[0] >= v[1] && v[1] >= v[2] ? "ok" : "order";
}
