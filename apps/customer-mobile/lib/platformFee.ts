/** Matches server PlatformFee: 5% of goods+delivery + A$0.40 flat. No max cap. */
export const PLATFORM_FEE_PERCENT = 0.05;
export const PLATFORM_FEE_FLAT_AUD = 0.4;

export function calculatePlatformFee(merchandiseAndDeliveryAud: number): number {
  const base = Math.max(0, merchandiseAndDeliveryAud);
  const percentPart = Math.round(base * PLATFORM_FEE_PERCENT * 100) / 100;
  return Math.round((percentPart + PLATFORM_FEE_FLAT_AUD) * 100) / 100;
}