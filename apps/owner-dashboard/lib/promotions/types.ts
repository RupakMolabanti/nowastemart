export type OfferType =
  | "special_offer"
  | "weekly_offer"
  | "back_in_stock"
  | "bogo_free"
  | "bogo_half"
  | "custom_message"
  | "damaged_product";

export type ProductRow = {
  productId?: string;
  ProductId?: string;
  sku?: string;
  Sku?: string;
  barcode?: string;
  Barcode?: string;
  name?: string;
  Name?: string;
  displayName?: string | null;
  DisplayName?: string | null;
  unitPrice?: number;
  UnitPrice?: number;
  imageUrl?: string;
  ImageUrl?: string;
  maxDiscountPercent?: number;
  MaxDiscountPercent?: number;
  nearestExpiry?: string;
  NearestExpiry?: string;
};

export type StoreRow = {
  storeId?: string;
  StoreId?: string;
  name?: string;
  Name?: string;
  city?: string;
  City?: string;
  addressLine1?: string;
  AddressLine1?: string;
  postalCode?: string;
  PostalCode?: string;
  phoneNumber?: string;
  PhoneNumber?: string;
  logoUrl?: string;
  LogoUrl?: string;
};
