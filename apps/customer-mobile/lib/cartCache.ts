import AsyncStorage from "@react-native-async-storage/async-storage";

const CART_STORE_KEY = "cartStoreId";
const CART_SNAPSHOT_KEY = "cartSnapshot";

export type CachedCart = {
  cartId: string;
  storeId: string;
  storeName: string;
  items: {
    productId: string;
    productName: string;
    barcode?: string;
    sku?: string;
    unitPrice: number;
    discountedUnitPrice?: number;
    quantity: number;
    imageUrl?: string;
  }[];
  subtotal: number;
};

export async function loadCachedCartStoreId(): Promise<string> {
  return (await AsyncStorage.getItem(CART_STORE_KEY)) ?? "";
}

export async function loadCachedCart(): Promise<CachedCart | null> {
  try {
    const raw = await AsyncStorage.getItem(CART_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedCart;
    if (!parsed || typeof parsed !== "object") return null;
    if (!parsed.storeId || !Array.isArray(parsed.items)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function persistCartSnapshot(cart: CachedCart | null): Promise<void> {
  if (!cart || !cart.storeId) {
    await AsyncStorage.multiRemove([CART_STORE_KEY, CART_SNAPSHOT_KEY]);
    return;
  }
  await AsyncStorage.setItem(CART_STORE_KEY, cart.storeId);
  await AsyncStorage.setItem(CART_SNAPSHOT_KEY, JSON.stringify(cart));
}

export async function clearCartCache(): Promise<void> {
  await AsyncStorage.multiRemove([CART_STORE_KEY, CART_SNAPSHOT_KEY]);
}