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
    subtitle: "Gold sale poster",
    primary: "#b8943f",
    secondary: "#f0d78c",
    badgeText: "Special Offer",
  },
  {
    id: "weekly_offer",
    label: "Weekly Offer",
    subtitle: "Mon–Thu deal",
    primary: "#8a7040",
    secondary: "#d4af5a",
    badgeText: "Weekly Offer",
  },
  {
    id: "back_in_stock",
    label: "Back in Stock",
    subtitle: "Bright restock",
    primary: "#ca8a04",
    secondary: "#f0d78c",
    badgeText: "Back in Stock",
  },
];

/** Imperfect-goods poster (separate workspace). */
export const CLEARANCE_OFFER_TYPE: OfferTypeMeta = {
  id: "damaged_product",
  label: "Imperfect Sale",
  subtitle: "Value poster",
  primary: "#9a7b2e",
  secondary: "#f0d78c",
  badgeText: "Imperfect Sale — Great Value",
};

export const OFFER_TYPES: OfferTypeMeta[] = [...PROMO_OFFER_TYPES, CLEARANCE_OFFER_TYPE];

export function getOfferMeta(type: OfferType): OfferTypeMeta {
  return OFFER_TYPES.find((o) => o.id === type) ?? PROMO_OFFER_TYPES[0];
}
