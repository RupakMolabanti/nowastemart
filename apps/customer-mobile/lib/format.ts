/**
 * Whole-number discount label for customer UI.
 * Rounds to nearest integer (e.g. 11.77 → 12). Hide badge when result is 0.
 */
export function formatDiscountPercent(value: number | null | undefined): number {
  if (value == null || !Number.isFinite(value) || value <= 0) return 0;
  const rounded = Math.round(value);
  return rounded < 1 ? 0 : rounded;
}
