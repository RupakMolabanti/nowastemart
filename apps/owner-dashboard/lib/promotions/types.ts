export type OfferType = "special_offer" | "weekly_offer" | "back_in_stock" | "damaged_product";

export type PosterInput = {
  productName: string;
  productImageUrl: string | null;
  productImageBlob?: Blob | null;
  originalPrice: number;
  salePrice: number | null;
  offerType: OfferType;
  storeName: string;
  storeAddress: string;
  storeLogoUrl: string | null;
  validUntil: string | null;
  issueDescription?: string | null;
  primaryColor?: string;
  secondaryColor?: string;
  showDiscountPercent?: boolean;
};

export type ProductRow = {
  productId?: string;
  ProductId?: string;
  sku?: string;
  Sku?: string;
  barcode?: string;
  Barcode?: string;
  name?: string;
  Name?: string;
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
