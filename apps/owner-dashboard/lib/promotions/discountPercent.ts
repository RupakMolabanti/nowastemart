/**
 * Discount % for promo posters — derived from was/now prices in cents so
 * float rounding does not understate (e.g. 10.96% → 11, not 10).
 * Fractional values round to the nearest whole percent (11.34 → 11).
 */
export function discountPercentFromPrices(original: number, sale: number): number {
  const origCents = Math.round(original * 100);
  const saleCents = Math.round(sale * 100);
  if (origCents <= 0 || saleCents >= origCents) return 0;

  const exactHundredths = ((origCents - saleCents) * 10000) / origCents;
  return Math.round(exactHundredths / 100);
}
