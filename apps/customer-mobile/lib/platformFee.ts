/** Matches server PlatformFee tiers on goods+delivery (AUD). */
export const PLATFORM_FEE_TIER1_MAX_AUD = 150;
export const PLATFORM_FEE_TIER2_MAX_AUD = 250;
export const PLATFORM_FEE_TIER1_AUD = 0.99;
export const PLATFORM_FEE_TIER2_AUD = 1.49;
export const PLATFORM_FEE_TIER3_AUD = 1.99;

export function calculatePlatformFee(merchandiseAndDeliveryAud: number): number {
  const base = Math.max(0, merchandiseAndDeliveryAud);
  if (base <= PLATFORM_FEE_TIER1_MAX_AUD) return PLATFORM_FEE_TIER1_AUD;
  if (base <= PLATFORM_FEE_TIER2_MAX_AUD) return PLATFORM_FEE_TIER2_AUD;
  return PLATFORM_FEE_TIER3_AUD;
}
