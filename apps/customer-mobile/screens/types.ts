import type { NormalizedOffer } from "../lib/normalize";

export type AuthScreenName = "login" | "register" | "forgot";

export type CatalogCardOffer = NormalizedOffer & { expiryLabel: string | null };

export type EnquiryProductContext = {
  productId: string;
  productName: string;
  category: string;
  barcode?: string;
  sku?: string;
  storeId?: string;
  storeName?: string;
};

export type CustomerEnquiry = {
  enquiryId: string;
  storeId: string;
  storeName: string;
  subject: string;
  message: string;
  status: string;
  ownerReply?: string;
  createdAtUtc: string;
};

export type ProductStoreSummary = {
  storeId: string;
  storeName: string;
  price: number;
  discountPercent: number;
  quantity: number;
  expiryLabel: string | null;
};
