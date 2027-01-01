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

/** API uses JsonStringEnumConverter — accept "StoreDelivery" or 1. */
export function enumNum(
  obj: unknown,
  keys: string[],
  nameMap: Record<string, number>
): number {
  const value = pick<number | string>(obj, ...keys);
  if (value == null || value === "") return 0;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const asNumber = Number(value);
  if (Number.isFinite(asNumber) && String(value).trim() !== "") return asNumber;
  const mapped = nameMap[String(value)];
  return mapped ?? 0;
}

const FULFILLMENT_TYPE_NAMES: Record<string, number> = {
  StorePickup: 0,
  storePickup: 0,
  StoreDelivery: 1,
  storeDelivery: 1,
  ThirdPartyDelivery: 2,
  thirdPartyDelivery: 2,
};

const PAYMENT_METHOD_NAMES: Record<string, number> = {
  PayInStore: 0,
  payInStore: 0,
  CashOnDelivery: 1,
  cashOnDelivery: 1,
  OnlineCard: 2,
  onlineCard: 2,
};

const PAYMENT_STATUS_NAMES: Record<string, number> = {
  NotRequired: 0,
  notRequired: 0,
  Pending: 1,
  pending: 1,
  Paid: 2,
  paid: 2,
  Failed: 3,
  failed: 3,
  Refunded: 4,
  refunded: 4,
};

const DELIVERY_PREFERENCE_NAMES: Record<string, number> = {
  HandToMe: 0,
  handToMe: 0,
  LeaveAtDoor: 1,
  leaveAtDoor: 1,
  RingDoorbell: 2,
  ringDoorbell: 2,
  CallOnArrival: 3,
  callOnArrival: 3,
  Custom: 4,
  custom: 4,
};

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
  latestExpiryDate?: string;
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
    latestExpiryDate: str(raw, "latestExpiryDate", "LatestExpiryDate") || undefined,
    availableQuantity: Math.max(0, num(raw, "availableQuantity", "AvailableQuantity")),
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
  postalCode?: string;
  phoneNumber?: string;
  description?: string;
  distanceKm?: number;
  deliveryRadiusKm?: number;
  pickupEnabled?: boolean;
  storeDeliveryEnabled?: boolean;
  isOpenNow?: boolean | null;
  openStatus?: string;
  todayHours?: string;
  weeklyHours?: {
    day: string;
    hoursLabel: string;
    isClosed: boolean;
    openTime?: string;
    closeTime?: string;
  }[];
};

function normalizeHoursDay(day: unknown): NonNullable<NormalizedStore["weeklyHours"]>[number] {
  return {
    day: str(day, "day", "Day"),
    hoursLabel: str(day, "hoursLabel", "HoursLabel"),
    isClosed: Boolean(pick(day, "isClosed", "IsClosed")),
    openTime: str(day, "openTime", "OpenTime") || undefined,
    closeTime: str(day, "closeTime", "CloseTime") || undefined,
  };
}

export function normalizeStore(raw: unknown): NormalizedStore {
  const weeklyRaw = pick<unknown[]>(raw, "weeklyHours", "WeeklyHours") ?? [];
  return {
    storeId: str(raw, "storeId", "StoreId"),
    name: str(raw, "name", "Name"),
    city: str(raw, "city", "City") || undefined,
    addressLine1: str(raw, "addressLine1", "AddressLine1") || undefined,
    postalCode: str(raw, "postalCode", "PostalCode") || undefined,
    phoneNumber: str(raw, "phoneNumber", "PhoneNumber") || undefined,
    description: str(raw, "description", "Description") || undefined,
    distanceKm: (() => {
      const n = num(raw, "distanceKm", "DistanceKm");
      return Number.isFinite(n) && n > 0 ? n : undefined;
    })(),
    deliveryRadiusKm: num(raw, "deliveryRadiusKm", "DeliveryRadiusKm") || undefined,
    pickupEnabled: Boolean(pick(raw, "pickupEnabled", "PickupEnabled") ?? true),
    storeDeliveryEnabled: Boolean(pick(raw, "storeDeliveryEnabled", "StoreDeliveryEnabled")),
    isOpenNow: pick(raw, "isOpenNow", "IsOpenNow") as boolean | null | undefined,
    openStatus: str(raw, "openStatus", "OpenStatus") || undefined,
    todayHours: str(raw, "todayHours", "TodayHours") || undefined,
    weeklyHours: weeklyRaw.map(normalizeHoursDay),
  };
}

export function normalizePickupHoursDays(raw: unknown): NonNullable<NormalizedStore["weeklyHours"]> {
  const weeklyRaw = pick<unknown[]>(raw, "weeklyHours", "WeeklyHours") ?? [];
  return weeklyRaw.map(normalizeHoursDay);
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
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export type FulfillmentOption = {
  type: number;
  available: boolean;
  blockReason?: string;
  deliveryFee?: number;
  etaHours?: number;
  etaLabel?: string;
  allowedPaymentMethods: number[];
};

export function normalizeFulfillmentOption(raw: unknown): FulfillmentOption {
  const paymentsRaw = pick<unknown[]>(raw, "allowedPaymentMethods", "AllowedPaymentMethods") ?? [];
  return {
    type: enumNum(raw, ["type", "Type"], FULFILLMENT_TYPE_NAMES),
    available: Boolean(pick(raw, "available", "Available")),
    blockReason: str(raw, "blockReason", "BlockReason") || undefined,
    deliveryFee: (() => {
      const fee = pick<number | string>(raw, "deliveryFee", "DeliveryFee");
      if (fee == null || fee === "") return undefined;
      const n = Number(fee);
      return Number.isFinite(n) ? n : undefined;
    })(),
    etaHours: num(raw, "etaHours", "EtaHours") || undefined,
    etaLabel: str(raw, "etaLabel", "EtaLabel") || undefined,
    allowedPaymentMethods: paymentsRaw.map((p) => {
      if (typeof p === "number") return p;
      const n = Number(p);
      if (Number.isFinite(n) && String(p).trim() !== "") return n;
      return PAYMENT_METHOD_NAMES[String(p)] ?? 0;
    }),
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
  statusLabel: string;
  subtotalAmount: number;
  discountAmount: number;
  totalAmount: number;
  deliveryFee: number;
  platformFeeAmount: number;
  itemMarkupAmount: number;
  walletAmountApplied: number;
  amountDue: number;
  canRequestReturn: boolean;
  refundedToWallet: boolean;
  returnRequestStatus?: string;
  returnRequestReason?: string;
  placedAtUtc: string;
  plannedPickupAtUtc?: string;
  deliveryEtaUtc?: string;
  customerNotes?: string;
  allowBrandSubstitution: boolean;
  deliveryPreference?: number;
  deliveryPreferenceNote?: string;
  unavailableCreditAmount: number;
  paymentRequired: boolean;
  /** Cash on delivery: the service fee is paid by card; the rest is paid in cash. */
  serviceFeeOnline: boolean;
  /** Amount to pay by card now (the service fee for cash on delivery orders). */
  onlinePaymentAmount: number;
  canCancel: boolean;
  deliveryAddress?: {
    line1: string;
    line2?: string;
    city: string;
    postalCode: string;
    phone?: string;
  };
  thirdPartyProvider?: string;
  thirdPartyTrackingUrl?: string;
  thirdPartySupportReference?: string;
  items: {
    productId: string;
    productName: string;
    quantity: number;
    unitPrice: number;
    discountedUnitPrice: number;
  }[];
};

/** Customer-facing labels aligned with Phase 9 notification names. */
export const ORDER_STATUS_LABELS: Record<string, string> = {
  Placed: "Placed",
  Confirmed: "Store accepted",
  Processing: "Packing",
  ReadyForPickup: "Ready to collect",
  OutForDelivery: "On the way",
  Arrived: "Arrived",
  Delivered: "Delivered",
  Cancelled: "Cancelled",
  Returned: "Returned",
  Unavailable: "Unavailable — store credit issued",
  ReturnRequested: "Return under review",
  "0": "Placed",
  "1": "Packing",
  "2": "Ready to collect",
  "3": "On the way",
  "4": "Delivered",
  "5": "Cancelled",
  "6": "Store accepted",
  "10": "Arrived",
  "7": "Returned",
  "8": "Unavailable — store credit issued",
  "9": "Return under review",
};

export type StoreWalletBalance = {
  storeId: string;
  storeName: string;
  balance: number;
};

export function normalizeStoreWalletBalance(raw: unknown): StoreWalletBalance {
  return {
    storeId: str(raw, "storeId", "StoreId"),
    storeName: str(raw, "storeName", "StoreName"),
    balance: num(raw, "balance", "Balance"),
  };
}

export function orderStatusLabel(status: string | number): string {
  const key = String(status);
  return ORDER_STATUS_LABELS[key] ?? key;
}

export function canCancelOrder(status: string | number): boolean {
  const label = orderStatusLabel(status);
  return label === "Placed" || label === "Accepted" || label === "Preparing";
}

export function normalizeOrder(raw: unknown): NormalizedOrder {
  const itemsRaw = pick<unknown[]>(raw, "items", "Items") ?? [];
  const statusRaw = pick<string | number>(raw, "status", "Status");
  const status = statusRaw == null ? "" : String(statusRaw);
  const addressRaw = pick<unknown>(raw, "deliveryAddress", "DeliveryAddress");
  return {
    orderId: str(raw, "orderId", "OrderId"),
    storeId: str(raw, "storeId", "StoreId"),
    storeName: str(raw, "storeName", "StoreName"),
    fulfillmentType: enumNum(raw, ["fulfillmentType", "FulfillmentType"], FULFILLMENT_TYPE_NAMES),
    paymentMethod: enumNum(raw, ["paymentMethod", "PaymentMethod"], PAYMENT_METHOD_NAMES),
    paymentStatus: enumNum(raw, ["paymentStatus", "PaymentStatus"], PAYMENT_STATUS_NAMES),
    status,
    statusLabel: orderStatusLabel(status),
    subtotalAmount: num(raw, "subtotalAmount", "SubtotalAmount"),
    discountAmount: num(raw, "discountAmount", "DiscountAmount"),
    totalAmount: num(raw, "totalAmount", "TotalAmount"),
    deliveryFee: num(raw, "deliveryFee", "DeliveryFee"),
    platformFeeAmount: num(raw, "platformFeeAmount", "PlatformFeeAmount"),
    itemMarkupAmount: num(raw, "itemMarkupAmount", "ItemMarkupAmount"),
    walletAmountApplied: num(raw, "walletAmountApplied", "WalletAmountApplied"),
    amountDue: num(raw, "amountDue", "AmountDue"),
    canRequestReturn: Boolean(pick(raw, "canRequestReturn", "CanRequestReturn")),
    refundedToWallet: Boolean(pick(raw, "refundedToWallet", "RefundedToWallet")),
    returnRequestStatus: (() => {
      const v = pick<string | number>(raw, "returnRequestStatus", "ReturnRequestStatus");
      return v == null ? undefined : String(v);
    })(),
    returnRequestReason: str(raw, "returnRequestReason", "ReturnRequestReason") || undefined,
    placedAtUtc: str(raw, "placedAtUtc", "PlacedAtUtc"),
    plannedPickupAtUtc: str(raw, "plannedPickupAtUtc", "PlannedPickupAtUtc") || undefined,
    deliveryEtaUtc: str(raw, "deliveryEtaUtc", "DeliveryEtaUtc") || undefined,
    customerNotes: str(raw, "customerNotes", "CustomerNotes") || undefined,
    allowBrandSubstitution: Boolean(pick(raw, "allowBrandSubstitution", "AllowBrandSubstitution")),
    deliveryPreference:
      pick(raw, "deliveryPreference", "DeliveryPreference") == null
        ? undefined
        : enumNum(raw, ["deliveryPreference", "DeliveryPreference"], DELIVERY_PREFERENCE_NAMES),
    deliveryPreferenceNote: str(raw, "deliveryPreferenceNote", "DeliveryPreferenceNote") || undefined,
    unavailableCreditAmount: num(raw, "unavailableCreditAmount", "UnavailableCreditAmount"),
    paymentRequired: Boolean(pick(raw, "paymentRequired", "PaymentRequired")),
    serviceFeeOnline: Boolean(pick(raw, "serviceFeeOnline", "ServiceFeeOnline")),
    onlinePaymentAmount: num(raw, "onlinePaymentAmount", "OnlinePaymentAmount"),
    canCancel: canCancelOrder(status),
    deliveryAddress: addressRaw
      ? {
          line1: str(addressRaw, "line1", "Line1"),
          line2: str(addressRaw, "line2", "Line2") || undefined,
          city: str(addressRaw, "city", "City"),
          postalCode: str(addressRaw, "postalCode", "PostalCode"),
          phone: str(addressRaw, "phone", "Phone") || undefined,
        }
      : undefined,
    thirdPartyProvider: str(raw, "thirdPartyProvider", "ThirdPartyProvider") || undefined,
    thirdPartyTrackingUrl: str(raw, "thirdPartyTrackingUrl", "ThirdPartyTrackingUrl") || undefined,
    thirdPartySupportReference: str(raw, "thirdPartySupportReference", "ThirdPartySupportReference") || undefined,
    items: aggregateOrderItems(
      itemsRaw.map((item) => ({
        productId: str(item, "productId", "ProductId"),
        productName: str(item, "productName", "ProductName"),
        quantity: num(item, "quantity", "Quantity"),
        unitPrice: num(item, "unitPrice", "UnitPrice"),
        discountedUnitPrice: num(item, "discountedUnitPrice", "DiscountedUnitPrice"),
      }))
    ),
  };
}

/** Merge lot-split lines (same product + price) into a single customer-facing row. */
function aggregateOrderItems(
  items: {
    productId: string;
    productName: string;
    quantity: number;
    unitPrice: number;
    discountedUnitPrice: number;
  }[]
) {
  const map = new Map<string, (typeof items)[number]>();
  for (const item of items) {
    const key = `${item.productId}|${item.unitPrice}|${item.discountedUnitPrice}|${item.productName}`;
    const existing = map.get(key);
    if (existing) {
      existing.quantity += item.quantity;
    } else {
      map.set(key, { ...item });
    }
  }
  return [...map.values()];
}

export type NormalizedAccountProfile = {
  userId: string;
  fullName: string;
  email: string;
  phoneNumber?: string;
  role: string;
  dealRemindersEnabled: boolean;
};

export function normalizeAccountProfile(raw: unknown): NormalizedAccountProfile {
  return {
    userId: str(raw, "userId", "UserId"),
    fullName: str(raw, "fullName", "FullName"),
    email: str(raw, "email", "Email"),
    phoneNumber: str(raw, "phoneNumber", "PhoneNumber") || undefined,
    role: str(raw, "role", "Role"),
    dealRemindersEnabled: pick(raw, "dealRemindersEnabled", "DealRemindersEnabled") !== false,
  };
}

export type NormalizedAddress = {
  addressId: string;
  label: string;
  line1: string;
  line2?: string;
  city: string;
  postalCode: string;
  phone?: string;
  latitude?: number;
  longitude?: number;
  isDefault: boolean;
};

/** Single-line delivery destination for checkout / order screens. */
export function formatDeliveryAddress(
  address?: {
    line1?: string | null;
    line2?: string | null;
    city?: string | null;
    postalCode?: string | null;
    phone?: string | null;
  } | null,
  opts?: { includePhone?: boolean }
): string {
  if (!address) return "";
  const parts = [
    address.line1?.trim(),
    address.line2?.trim(),
    [address.city?.trim(), address.postalCode?.trim()].filter(Boolean).join(" "),
  ].filter(Boolean);
  const base = parts.join(", ");
  if (!base) return "";
  if (opts?.includePhone && address.phone?.trim()) {
    return `${base} · ${address.phone.trim()}`;
  }
  return base;
}

export function normalizeAddress(raw: unknown): NormalizedAddress {
  const lat = pick<number | string>(raw, "latitude", "Latitude");
  const lng = pick<number | string>(raw, "longitude", "Longitude");
  return {
    addressId: str(raw, "addressId", "AddressId", "id", "Id"),
    label: str(raw, "label", "Label") || "Home",
    line1: str(raw, "line1", "Line1"),
    line2: str(raw, "line2", "Line2") || undefined,
    city: str(raw, "city", "City"),
    postalCode: str(raw, "postalCode", "PostalCode"),
    phone: str(raw, "phone", "Phone") || undefined,
    latitude: lat == null || lat === "" ? undefined : Number(lat),
    longitude: lng == null || lng === "" ? undefined : Number(lng),
    isDefault: Boolean(pick(raw, "isDefault", "IsDefault")),
  };
}

export const FULFILLMENT_LABELS: Record<number, string> = {
  0: "Collect in store",
  1: "Store delivery",
  2: "DoorDash delivery",
};

export const PAYMENT_LABELS: Record<number, string> = {
  0: "Pay in store",
  1: "Cash on delivery",
  2: "Pay online",
};

export { PAYMENT_STATUS_LABELS } from "./stripeCheckout";

