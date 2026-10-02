/** Whole-number discount label for customer UI. */
export function formatDiscountPercent(value: number | null | undefined): number {
  if (value == null || !Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value);
}
