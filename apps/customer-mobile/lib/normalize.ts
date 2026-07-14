export function pick<T>(obj: unknown, ...keys: string[]): T | undefined {
  if (!obj || typeof obj !== "object") return undefined;
  const record = obj as Record<string, unknown>;
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== null) return record[key] as T;
  }
  return undefined;
}

export function str(obj: unknown, ...keys: string[]): string {
  const value = pick<string | number>(obj, ...keys);
  return value == null ? "" : String(value);
}

export function num(obj: unknown, ...keys: string[]): number {
  const value = pick<number | string>(obj, ...keys);
  if (value == null || value === "") return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function displayProductCode(barcode?: string | null, sku?: string | null) {
  const code = (barcode ?? "").trim() || (sku ?? "").trim();
  return code || "—";
}

export type NormalizedOffer = {
  productId: string;
  productName: string;
  category: string;
  storeId: string;
  storeName: string;
  originalPrice: number;
  discountPercent: number;
  discountedPrice: number;
  expiryDate: string;
  availableQuantity: number;
  isDamaged: boolean;
  damageNotes?: string;
  barcode?: string;
  sku?: string;
  imageUrl?: string;
};

export function normalizeOffer(raw: unknown): NormalizedOffer {
  return {
    productId: str(raw, "productId", "ProductId"),
    productName: str(raw, "productName", "ProductName", "name", "Name"),
    category: str(raw, "category", "Category"),
    storeId: str(raw, "storeId", "StoreId"),
    storeName: str(raw, "storeName", "StoreName"),
    originalPrice: num(raw, "originalPrice", "OriginalPrice", "unitPrice", "UnitPrice"),
    discountPercent: num(raw, "discountPercent", "DiscountPercent"),
    discountedPrice: num(raw, "discountedPrice", "DiscountedPrice"),
    expiryDate: str(raw, "expiryDate", "ExpiryDate"),
    availableQuantity: num(raw, "availableQuantity", "AvailableQuantity"),
    isDamaged: Boolean(pick(raw, "isDamaged", "IsDamaged")),
    damageNotes: str(raw, "damageNotes", "DamageNotes") || undefined,
    barcode: str(raw, "barcode", "Barcode") || undefined,
    sku: str(raw, "sku", "Sku") || undefined,
    imageUrl: str(raw, "imageUrl", "ImageUrl") || undefined,
  };
}

export type NormalizedCartItem = {
  productId: string;
  productName: string;
  barcode?: string;
  sku?: string;
  unitPrice: number;
  discountedUnitPrice?: number;
  quantity: number;
  imageUrl?: string;
};

export function normalizeCartItem(raw: unknown): NormalizedCartItem {
  return {
    productId: str(raw, "productId", "ProductId"),
    productName: str(raw, "productName", "ProductName"),
    barcode: str(raw, "barcode", "Barcode") || undefined,
    sku: str(raw, "sku", "Sku") || undefined,
    unitPrice: num(raw, "unitPrice", "UnitPrice"),
    discountedUnitPrice: num(raw, "discountedUnitPrice", "DiscountedUnitPrice") || undefined,
    quantity: num(raw, "quantity", "Quantity"),
    imageUrl: str(raw, "imageUrl", "ImageUrl") || undefined,
  };
}

export type NormalizedWishlistItem = NormalizedCartItem & {
  category: string;
  storeId: string;
  storeName: string;
};

export function normalizeWishlistItem(raw: unknown): NormalizedWishlistItem {
  return {
    ...normalizeCartItem(raw),
    category: str(raw, "category", "Category"),
    storeId: str(raw, "storeId", "StoreId"),
    storeName: str(raw, "storeName", "StoreName"),
  };
}

export type NormalizedStore = {
  storeId: string;
  name: string;
  city?: string;
  addressLine1?: string;
  distanceKm?: number;
};

export function normalizeStore(raw: unknown): NormalizedStore {
  return {
    storeId: str(raw, "storeId", "StoreId"),
    name: str(raw, "name", "Name"),
    city: str(raw, "city", "City") || undefined,
    addressLine1: str(raw, "addressLine1", "AddressLine1") || undefined,
    distanceKm: num(raw, "distanceKm", "DistanceKm") || undefined,
  };
}

export type NormalizedPickupVisit = {
  visitId: string;
  storeId: string;
  storeName: string;
  plannedPickupAtUtc: string;
  status: string;
  submittedAtUtc: string;
  items: { productId: string; productName: string; quantity: number }[];
};

export function normalizePickupVisit(raw: unknown): NormalizedPickupVisit {
  const itemsRaw = pick<unknown[]>(raw, "items", "Items") ?? [];
  return {
    visitId: str(raw, "visitId", "VisitId"),
    storeId: str(raw, "storeId", "StoreId"),
    storeName: str(raw, "storeName", "StoreName"),
    plannedPickupAtUtc: str(raw, "plannedPickupAtUtc", "PlannedPickupAtUtc"),
    status: str(raw, "status", "Status"),
    submittedAtUtc: str(raw, "submittedAtUtc", "SubmittedAtUtc"),
    items: itemsRaw.map((item) => ({
      productId: str(item, "productId", "ProductId"),
      productName: str(item, "productName", "ProductName"),
      quantity: num(item, "quantity", "Quantity"),
    })),
  };
}

export function formatVisitWhen(iso: string) {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

export type FulfillmentOption = {
  type: number;
  available: boolean;
  blockReason?: string;
  deliveryFee?: number;
  etaHours?: number;
  allowedPaymentMethods: number[];
};

export function normalizeFulfillmentOption(raw: unknown): FulfillmentOption {
  const paymentsRaw = pick<unknown[]>(raw, "allowedPaymentMethods", "AllowedPaymentMethods") ?? [];
  return {
    type: num(raw, "type", "Type"),
    available: Boolean(pick(raw, "available", "Available")),
    blockReason: str(raw, "blockReason", "BlockReason") || undefined,
    deliveryFee: num(raw, "deliveryFee", "DeliveryFee") || undefined,
    etaHours: num(raw, "etaHours", "EtaHours") || undefined,
    allowedPaymentMethods: paymentsRaw.map((p) => Number(p)),
  };
}

export type NormalizedOrder = {
  orderId: string;
  storeId: string;
  storeName: string;
  fulfillmentType: number;
  paymentMethod: number;
  paymentStatus: number;
  status: string;
  totalAmount: number;
  deliveryFee: number;
  placedAtUtc: string;
  plannedPickupAtUtc?: string;
  deliveryEtaUtc?: string;
  paymentRequired: boolean;
  items: { productId: string; productName: string; quantity: number }[];
};

export function normalizeOrder(raw: unknown): NormalizedOrder {
  const itemsRaw = pick<unknown[]>(raw, "items", "Items") ?? [];
  return {
    orderId: str(raw, "orderId", "OrderId"),
    storeId: str(raw, "storeId", "StoreId"),
    storeName: str(raw, "storeName", "StoreName"),
    fulfillmentType: num(raw, "fulfillmentType", "FulfillmentType"),
    paymentMethod: num(raw, "paymentMethod", "PaymentMethod"),
    paymentStatus: num(raw, "paymentStatus", "PaymentStatus"),
    status: str(raw, "status", "Status"),
    totalAmount: num(raw, "totalAmount", "TotalAmount"),
    deliveryFee: num(raw, "deliveryFee", "DeliveryFee"),
    placedAtUtc: str(raw, "placedAtUtc", "PlacedAtUtc"),
    plannedPickupAtUtc: str(raw, "plannedPickupAtUtc", "PlannedPickupAtUtc") || undefined,
    deliveryEtaUtc: str(raw, "deliveryEtaUtc", "DeliveryEtaUtc") || undefined,
    paymentRequired: Boolean(pick(raw, "paymentRequired", "PaymentRequired")),
    items: itemsRaw.map((item) => ({
      productId: str(item, "productId", "ProductId"),
      productName: str(item, "productName", "ProductName"),
      quantity: num(item, "quantity", "Quantity"),
    })),
  };
}

export const FULFILLMENT_LABELS: Record<number, string> = {
  0: "Collect in store",
  1: "Store delivery",
  2: "Courier delivery",
};

export const PAYMENT_LABELS: Record<number, string> = {
  0: "Pay in store",
  1: "Cash on delivery",
  2: "Pay online",
};

export { PAYMENT_STATUS_LABELS } from "./stripeCheckout";

