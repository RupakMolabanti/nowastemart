import type { OfferType } from "./types";

export type OfferTypeMeta = {
  id: OfferType;
  label: string;
  subtitle: string;
  primary: string;
  secondary: string;
  badgeText: string;
};

/** Standard promo posters — expiry deals, weekly specials, restocks, BOGO, custom. */
export const PROMO_OFFER_TYPES: OfferTypeMeta[] = [
  {
    id: "special_offer",
    label: "Special Offer",
    subtitle: "Premium sale poster",
    primary: "#1a2332",
    secondary: "#c9a962",
    badgeText: "Special Offer",
  },
  {
    id: "weekly_offer",
    label: "Weekly Offer",
    subtitle: "Premium weekly deal poster",
    primary: "#1e3a5f",
    secondary: "#d4b86a",
    badgeText: "Weekly Offer",
  },
  {
    id: "back_in_stock",
    label: "Back in Stock",
    subtitle: "Premium restock poster",
    primary: "#1e3d38",
    secondary: "#e8d5a3",
    badgeText: "Back in Stock",
  },
  {
    id: "bogo_free",
    label: "Buy 1 Get 1 Free",
    subtitle: "BOGO — second item free",
    primary: "#2b1d3a",
    secondary: "#e8b86d",
    badgeText: "Buy 1 Get 1 Free",
  },
  {
    id: "bogo_half",
    label: "Buy 1 Get 1 Half Price",
    subtitle: "Second item 50% off",
    primary: "#1a2f3d",
    secondary: "#f0c14b",
    badgeText: "Buy 1 Get 1 Half Price",
  },
  {
    id: "custom_message",
    label: "Custom Message",
    subtitle: "Write your own offer headline",
    primary: "#25201a",
    secondary: "#d6b07a",
    badgeText: "Custom Offer",
  },
];

/** Imperfect-goods poster (separate workspace). */
export const CLEARANCE_OFFER_TYPE: OfferTypeMeta = {
  id: "damaged_product",
  label: "Imperfect Sale",
  subtitle: "Premium imperfect-goods poster",
  primary: "#2a2220",
  secondary: "#c9a962",
  badgeText: "Imperfect Sale",
};

export const OFFER_TYPES: OfferTypeMeta[] = [...PROMO_OFFER_TYPES, CLEARANCE_OFFER_TYPE];

export function getOfferMeta(type: OfferType): OfferTypeMeta {
  return OFFER_TYPES.find((o) => o.id === type) ?? PROMO_OFFER_TYPES[0];
}
