import type { OfferType } from "./types";

export type OfferTypeMeta = {
  id: OfferType;
  label: string;
  subtitle: string;
  primary: string;
  secondary: string;
  badgeText: string;
};

/** Standard promo posters — expiry deals, weekly specials, restocks. */
export const PROMO_OFFER_TYPES: OfferTypeMeta[] = [
  {
    id: "special_offer",
    label: "Special Offer",
    subtitle: "Bold sale poster",
    primary: "#8f1212",
    secondary: "#f5c518",
    badgeText: "Special Offer",
  },
  {
    id: "weekly_offer",
    label: "Weekly Offer",
    subtitle: "Bold weekly deal poster",
    primary: "#1e4d8c",
    secondary: "#fbbf24",
    badgeText: "Weekly Offer",
  },
  {
    id: "back_in_stock",
    label: "Back in Stock",
    subtitle: "Bold restock poster",
    primary: "#166534",
    secondary: "#fcd34d",
    badgeText: "Back in Stock",
  },
];

/** Imperfect-goods poster (separate workspace). */
export const CLEARANCE_OFFER_TYPE: OfferTypeMeta = {
  id: "damaged_product",
  label: "Imperfect Sale",
  subtitle: "Bold imperfect-goods poster",
  primary: "#8f1212",
  secondary: "#f5c518",
  badgeText: "Imperfect Sale",
};

export const OFFER_TYPES: OfferTypeMeta[] = [...PROMO_OFFER_TYPES, CLEARANCE_OFFER_TYPE];

export function getOfferMeta(type: OfferType): OfferTypeMeta {
  return OFFER_TYPES.find((o) => o.id === type) ?? PROMO_OFFER_TYPES[0];
}
