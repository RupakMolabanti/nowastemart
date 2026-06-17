const audFormatter = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Format a dollar amount as Australian dollars (e.g. $12.50). */
export function formatAud(amount: number): string {
  return audFormatter.format(Number.isFinite(amount) ? amount : 0);
}
