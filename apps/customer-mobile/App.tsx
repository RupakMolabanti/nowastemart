import AsyncStorage from "@react-native-async-storage/async-storage";
import { handleURLCallback, StripeProvider } from "@stripe/stripe-react-native";
import * as Linking from "expo-linking";
import * as Location from "expo-location";
import * as WebBrowser from "expo-web-browser";
import React, { useEffect, useMemo, useState } from "react";
import { Alert, AppState, Platform, SafeAreaView, ScrollView, Text, View } from "react-native";
import { BarcodeScannerModal } from "./components/BarcodeScannerModal";
import { PromoBannerCarousel, type PromoBannerItem } from "./components/PromoBannerCarousel";
import { AppTopBar, AuthHero, CatalogSearchBar, FeedHeader, ScreenBody, type CatalogSearchMode } from "./components/layout";
import {
  AmbientBackground,
  BottomNav,
  ButtonRow,
  Card,
  CartItemRow,
  CartSummary,
  CategoryChip,
  EmptyState,
  HelpSupport,
  LoadMoreButton,
  CartQtyControls,
  OfferCard,
  PremiumInput,
  PrimaryButton,
  ProductCodeRow,
  ProductImage,
  SecondaryButton,
  SectionTitle,
  StatusBanner,
  StoreCard,
  VisitCard,
  LoadingSpinner,
} from "./components/ui";
import { formatAud } from "./lib/currency";
import { installGlobalErrorHandlers, reportCrash } from "./lib/crashReporting";
import { describeCaughtError, describeHttpError, resilientFetch } from "./lib/network";
import { getLocationFix, openAppSettings } from "./lib/location";
import {
  formatVisitWhen,
  normalizeAccountProfile,
  normalizeAddress,
  normalizeCartItem,
  normalizeOffer,
  normalizeOrder,
  normalizeFulfillmentOption,
  normalizeStore,
  FULFILLMENT_LABELS,
  PAYMENT_LABELS,
  PAYMENT_STATUS_LABELS,
  type FulfillmentOption,
  type NormalizedAccountProfile,
  type NormalizedAddress,
  type NormalizedOrder,
  num,
  pick,
  str,
  type NormalizedOffer,
  type NormalizedStore,
} from "./lib/normalize";
import { phoneValidationMessage } from "./lib/phone";
import { ensureNotificationPermission, registerForPushNotifications } from "./lib/push";
import { colors, shared, typography } from "./theme";
import { createOrderCheckout, presentNativePayment, refreshOrder } from "./lib/stripeCheckout";

installGlobalErrorHandlers();

const API = process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://localhost:5080";
const PAGE_SIZE = 20;
const ORDER_POLL_MS = 15000;
const STRIPE_MERCHANT_ID = "merchant.com.nowastemart.customer";

export default function App() {
  const [publishableKey, setPublishableKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await resilientFetch(`${API}/api/payments/config`);
        const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        const key = String(body.publishableKey ?? body.PublishableKey ?? "");
        if (!cancelled) setPublishableKey(key);
      } catch {
        if (!cancelled) setPublishableKey("");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (publishableKey === null) {
    return (
      <SafeAreaView style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.bg }}>
        <LoadingSpinner />
      </SafeAreaView>
    );
  }

  return (
    <StripeProvider
      publishableKey={publishableKey || "pk_placeholder"}
      merchantIdentifier={STRIPE_MERCHANT_ID}
      urlScheme="nowastemart"
    >
      <AppRoot />
    </StripeProvider>
  );
}

type Screen =
  | "login"
  | "register"
  | "forgot"
  | "home"
  | "deals"
  | "imperfectSale"
  | "search"
  | "product"
  | "shoppingList"
  | "enquiries"
  | "pickupVisits"
  | "orderDetails"
  | "scheduleConfirm"
  | "account"
  | "storeDetails"
  | "storeCatalog";

type AuthResponse = {
  accessToken?: string;
  AccessToken?: string;
  refreshToken?: string;
  RefreshToken?: string;
};

type CartState = {
  cartId: string;
  storeId: string;
  storeName: string;
  items: ReturnType<typeof normalizeCartItem>[];
  subtotal: number;
};

type ProductDetailsState = {
  productId: string;
  productName: string;
  description?: string;
  category: string;
  unitPrice: number;
  imageUrl?: string;
  barcode?: string;
  sku?: string;
  nutritionSummary?: string;
  offers: NormalizedOffer[];
};

const NAV_SCREENS: Screen[] = ["home", "deals", "imperfectSale", "search", "shoppingList", "pickupVisits"];

function authTitle(screen: Screen): string {
  if (screen === "login") return "Sign in";
  if (screen === "register") return "Create account";
  return "Reset password";
}

function screenTitle(screen: Screen): string {
  switch (screen) {
    case "home":
      return "Home";
    case "deals":
      return "Deals";
    case "imperfectSale":
      return "Imperfect sale";
    case "search":
      return "Search";
    case "shoppingList":
      return "Checkout";
    case "enquiries":
      return "Ask a store";
    case "product":
      return "Product";
    case "pickupVisits":
      return "My orders";
    case "orderDetails":
      return "Order details";
    case "scheduleConfirm":
      return "Visit scheduled";
    case "account":
      return "Account";
    case "storeDetails":
      return "Store details";
    case "storeCatalog":
      return "Store";
    default:
      return "Inficart";
  }
}

function screenSubtitle(screen: Screen): string | undefined {
  switch (screen) {
    case "home":
      return "Browse in-stock products nearby";
    case "deals":
      return "Products on sale right now";
    case "imperfectSale":
      return "Clearance and marked-down stock";
    case "search":
      return "Search by name, category, or barcode";
    case "shoppingList":
      return "Your cart and checkout";
    case "enquiries":
      return "Message a supermarket — they reply here";
    case "pickupVisits":
      return "Track pickup and delivery orders";
    case "account":
      return "Your profile, addresses, and wallet";
    case "storeDetails":
      return "Hours, status, and how to visit";
    case "storeCatalog":
      return "Products from this store";
    default:
      return undefined;
  }
}

function bottomNavTab(screen: Screen): "home" | "deals" | "list" | "orders" {
  if (screen === "shoppingList") return "list";
  if (screen === "pickupVisits") return "orders";
  if (screen === "deals") return "deals";
  return "home";
}

function canGoBack(screen: Screen): boolean {
  return screen === "product" || screen === "orderDetails" || screen === "scheduleConfirm"
    || screen === "imperfectSale" || screen === "account" || screen === "storeDetails" || screen === "enquiries"
    || screen === "storeCatalog";
}

function parsePagedOffers(body: unknown, previous: NormalizedOffer[]) {
  const itemsRaw = pick<unknown[]>(body, "items", "Items") ?? [];
  const mapped = itemsRaw.map(normalizeOffer);
  const hasNext = Boolean(pick(body, "hasNextPage", "HasNextPage"));
  const total = num(body, "totalCount", "TotalCount");
  const page = num(body, "page", "Page");
  return {
    items: previous.length > 0 ? [...previous, ...mapped] : mapped,
    hasNext,
    total,
    page,
  };
}

function expiryDay(value: string): string | null {
  if (!value || value.startsWith("0001")) return null;
  return value.slice(0, 10);
}

function expiryRangeLabel(dates: string[]): string | null {
  const unique = [...new Set(dates.map(expiryDay).filter((d): d is string => Boolean(d)))].sort();
  if (unique.length === 0) return null;
  if (unique.length === 1) return `exp ${unique[0]}`;
  return `exp ${unique[0]} – ${unique[unique.length - 1]}`;
}

function offerUnitPrice(offer: NormalizedOffer) {
  return offer.discountPercent > 0 ? offer.discountedPrice : offer.originalPrice;
}

function bestPricedLot(lots: NormalizedOffer[]) {
  const inStock = lots.filter((o) => o.availableQuantity > 0);
  const pool = (inStock.length > 0 ? inStock : lots).slice();
  pool.sort((a, b) => offerUnitPrice(a) - offerUnitPrice(b));
  return pool[0];
}

function groupOffersByStore(offers: NormalizedOffer[]) {
  const byStore = new Map<string, NormalizedOffer[]>();
  for (const offer of offers) {
    const list = byStore.get(offer.storeId) ?? [];
    list.push(offer);
    byStore.set(offer.storeId, list);
  }

  return [...byStore.values()].map((lots) => {
    const first = lots[0];
    const best = bestPricedLot(lots);
    const quantity = lots.reduce((sum, o) => sum + Math.max(0, o.availableQuantity), 0);
    return {
      storeId: first.storeId,
      storeName: first.storeName,
      price: offerUnitPrice(best),
      discountPercent: best.discountPercent,
      quantity,
      expiryLabel: expiryRangeLabel(lots.map((o) => o.expiryDate)),
    };
  });
}

type CatalogCardOffer = NormalizedOffer & { expiryLabel: string | null };

function catalogGroupKey(offer: NormalizedOffer) {
  const barcode = (offer.barcode ?? "").replace(/\s/g, "");
  return `${barcode || offer.productId}:${offer.storeId}`;
}

function lotExpiryDates(offer: NormalizedOffer) {
  return [offer.expiryDate, offer.latestExpiryDate ?? ""];
}

function groupCatalogOffers(offers: NormalizedOffer[]): CatalogCardOffer[] {
  const byKey = new Map<string, NormalizedOffer[]>();
  for (const offer of offers) {
    const key = catalogGroupKey(offer);
    const list = byKey.get(key) ?? [];
    list.push(offer);
    byKey.set(key, list);
  }

  return [...byKey.values()].map((lots) => {
    const best = bestPricedLot(lots);
    return {
      ...best,
      availableQuantity: lots.reduce((sum, o) => sum + Math.max(0, o.availableQuantity), 0),
      isDamaged: lots.some((o) => o.isDamaged),
      expiryLabel: expiryRangeLabel(lots.flatMap(lotExpiryDates)),
    };
  });
}

function AppRoot() {
  const [booting, setBooting] = useState(true);
  const [screen, setScreen] = useState<Screen>("login");
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [search, setSearch] = useState("");
  const [searchMode, setSearchMode] = useState<CatalogSearchMode>("products");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [categories, setCategories] = useState<{ name: string; offerCount: number }[]>([]);
  const [scannerOpen, setScannerOpen] = useState(false);

  const [homeItems, setHomeItems] = useState<NormalizedOffer[]>([]);
  const [homeBanners, setHomeBanners] = useState<PromoBannerItem[]>([]);
  const [homePage, setHomePage] = useState(1);
  const [homeHasMore, setHomeHasMore] = useState(false);
  const [dealItems, setDealItems] = useState<NormalizedOffer[]>([]);
  const [dealPage, setDealPage] = useState(1);
  const [dealHasMore, setDealHasMore] = useState(false);

  const [imperfectSaleItems, setImperfectSaleItems] = useState<NormalizedOffer[]>([]);
  const [imperfectPage, setImperfectPage] = useState(1);
  const [imperfectHasMore, setImperfectHasMore] = useState(false);

  const [storeCatalogStoreId, setStoreCatalogStoreId] = useState("");
  const [storeCatalogStoreName, setStoreCatalogStoreName] = useState("");
  const [storeCatalogProductIds, setStoreCatalogProductIds] = useState<string[]>([]);
  const [storeCatalogItems, setStoreCatalogItems] = useState<NormalizedOffer[]>([]);
  const [storeCatalogPage, setStoreCatalogPage] = useState(1);
  const [storeCatalogHasMore, setStoreCatalogHasMore] = useState(false);
  const [storeCatalogLinkedOnly, setStoreCatalogLinkedOnly] = useState(false);

  const [searchItems, setSearchItems] = useState<NormalizedOffer[]>([]);
  const [searchPage, setSearchPage] = useState(1);
  const [searchHasMore, setSearchHasMore] = useState(false);

  const [nearbyStores, setNearbyStores] = useState<NormalizedStore[]>([]);
  const [storeSearch, setStoreSearch] = useState("");
  const [storeSearchResults, setStoreSearchResults] = useState<NormalizedStore[]>([]);
  const [selectedStore, setSelectedStore] = useState<NormalizedStore | null>(null);

  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [productReturnScreen, setProductReturnScreen] = useState<Screen>("home");
  const [productDetails, setProductDetails] = useState<ProductDetailsState | null>(null);

  const [cartStoreId, setCartStoreId] = useState("");
  const [cart, setCart] = useState<CartState | null>(null);
  const [stockWatchProductIds, setStockWatchProductIds] = useState<Set<string>>(new Set());
  const [myEnquiries, setMyEnquiries] = useState<
    {
      enquiryId: string;
      storeId: string;
      storeName: string;
      subject: string;
      message: string;
      status: string;
      ownerReply?: string;
      createdAtUtc: string;
    }[]
  >([]);
  const [enquiryStoreId, setEnquiryStoreId] = useState("");
  const [enquirySubject, setEnquirySubject] = useState("");
  const [enquiryMessage, setEnquiryMessage] = useState("");
  const [enquiryStores, setEnquiryStores] = useState<NormalizedStore[]>([]);
  const [enquiryProduct, setEnquiryProduct] = useState<{
    productId: string;
    productName: string;
    category: string;
    barcode?: string;
    sku?: string;
    storeId?: string;
    storeName?: string;
  } | null>(null);

  const [lastOrder, setLastOrder] = useState<NormalizedOrder | null>(null);
  const [myOrders, setMyOrders] = useState<NormalizedOrder[]>([]);

  const [pickupDate, setPickupDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [pickupTime, setPickupTime] = useState("10:00");
  const [pickupNotes, setPickupNotes] = useState("");

  const [fulfillmentType, setFulfillmentType] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState(0);
  const [useWalletCredit, setUseWalletCredit] = useState(true);
  const [walletBalance, setWalletBalance] = useState(0);
  const [fulfillmentOptions, setFulfillmentOptions] = useState<FulfillmentOption[]>([]);
  const [deliveryLine1, setDeliveryLine1] = useState("");
  const [deliveryLine2, setDeliveryLine2] = useState("");
  const [deliveryCity, setDeliveryCity] = useState("");
  const [deliveryPostal, setDeliveryPostal] = useState("");
  const [deliveryPhone, setDeliveryPhone] = useState("");
  const [deliveryLat, setDeliveryLat] = useState<number | null>(null);
  const [deliveryLng, setDeliveryLng] = useState<number | null>(null);
  const [locatingDelivery, setLocatingDelivery] = useState(false);
  const [savedAddresses, setSavedAddresses] = useState<NormalizedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [addressLabel, setAddressLabel] = useState("Home");
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [saveAddressAsDefault, setSaveAddressAsDefault] = useState(true);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [accountShowAddressForm, setAccountShowAddressForm] = useState(false);
  const [accountProfile, setAccountProfile] = useState<NormalizedAccountProfile | null>(null);
  const [profileFullName, setProfileFullName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [editingProfile, setEditingProfile] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    async function init() {
      const token = await AsyncStorage.getItem("accessToken");
      const refresh = await AsyncStorage.getItem("refreshToken");
      const savedStoreId = await AsyncStorage.getItem("cartStoreId");
      setAccessToken(token);
      setRefreshToken(refresh);
      if (savedStoreId) setCartStoreId(savedStoreId);
      setScreen(token ? "home" : "login");
      setBooting(false);
    }
    void init();
  }, []);

  useEffect(() => {
    if (!accessToken) return;
    void refreshSavedState();
    void registerForPushNotifications(authedFetch).catch(() => {
      // Permission may be denied — in-app notices still work.
    });
  }, [accessToken]);

  useEffect(() => {
    if (!accessToken) return;
    if (screen !== "pickupVisits" && screen !== "orderDetails" && screen !== "scheduleConfirm") return;

    let cancelled = false;
    async function poll() {
      try {
        if (screen === "orderDetails" && lastOrder?.orderId) {
          const refreshed = await refreshOrder(authedFetch, lastOrder.orderId);
          if (cancelled) return;
          const normalized = normalizeOrder(refreshed);
          setLastOrder(normalized);
          setMyOrders((prev) => prev.map((o) => (o.orderId === normalized.orderId ? normalized : o)));
        } else if (screen === "scheduleConfirm" && lastOrder?.orderId) {
          const refreshed = await refreshOrder(authedFetch, lastOrder.orderId);
          if (cancelled) return;
          setLastOrder(normalizeOrder(refreshed));
        } else if (screen === "pickupVisits") {
          const res = await authedFetch(`/api/customer/orders`, { method: "GET" });
          if (!res.ok || cancelled) return;
          const body = await res.json().catch(() => []);
          setMyOrders((Array.isArray(body) ? body : []).map(normalizeOrder));
        }
      } catch {
        // Polling is best-effort.
      }
    }

    const id = setInterval(() => void poll(), ORDER_POLL_MS);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void poll();
    });
    return () => {
      cancelled = true;
      clearInterval(id);
      sub.remove();
    };
  }, [accessToken, screen, lastOrder?.orderId]);

  useEffect(() => {
    if (!accessToken) return;

    async function handlePaymentReturn(url: string) {
      try {
        const stripeHandled = await handleURLCallback(url);
        if (stripeHandled) return;
      } catch {
        // Not a Stripe callback — continue with browser checkout deep links.
      }
      if (!url.includes("payment/")) return;
      try {
        const parsed = Linking.parse(url);
        const orderId = typeof parsed.queryParams?.orderId === "string" ? parsed.queryParams.orderId : null;
        if (!orderId) return;
        const cancelled = url.includes("payment/cancel");
        if (cancelled) {
          setNotice("Payment cancelled. Your order is saved — you can pay anytime from My orders.");
          setError(null);
        }
        await syncOrderPaymentStatus(orderId, { cancelled });
      } catch {
        // Ignore malformed deep links.
      }
    }

    void Linking.getInitialURL().then((url) => {
      if (url) void handlePaymentReturn(url);
    });

    const sub = Linking.addEventListener("url", ({ url }) => {
      void handlePaymentReturn(url);
    });

    return () => sub.remove();
  }, [accessToken]);

  useEffect(() => {
    if (!accessToken) return;
    if (screen === "home") {
      void loadHome(1, false);
      void loadHomeBanners();
    }
    if (screen === "deals") void loadDeals(1, false);
    if (screen === "imperfectSale") void loadImperfectSale(1, false);
    if (screen === "search") void loadCategories();
  }, [screen, accessToken]);

  useEffect(() => {
    if (!accessToken || !cartStoreId || screen !== "shoppingList") return;
    if (fulfillmentType === 0) return;
    void loadFulfillmentOptions(cartStoreId, {
      lat: deliveryLat,
      lng: deliveryLng,
      preserveSelection: true,
    });
  }, [accessToken, cartStoreId, screen, deliveryLat, deliveryLng, fulfillmentType]);

  useEffect(() => {
    if (!accessToken || screen !== "account") return;
    void loadProfile();
    void loadWallet();
    void loadAddresses({ autoSelectForCheckout: false });
    setAccountShowAddressForm(false);
    setEditingProfile(false);
  }, [accessToken, screen]);

  const cartQtyByProduct = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart?.items ?? []) map.set(item.productId, item.quantity);
    return map;
  }, [cart]);

  async function saveTokens(auth: AuthResponse) {
    const nextAccess = auth.accessToken ?? auth.AccessToken ?? null;
    const nextRefresh = auth.refreshToken ?? auth.RefreshToken ?? null;
    setAccessToken(nextAccess);
    setRefreshToken(nextRefresh);
    if (nextAccess) await AsyncStorage.setItem("accessToken", nextAccess);
    if (nextRefresh) await AsyncStorage.setItem("refreshToken", nextRefresh);
  }

  async function clearTokens() {
    setAccessToken(null);
    setRefreshToken(null);
    await AsyncStorage.removeItem("accessToken");
    await AsyncStorage.removeItem("refreshToken");
    await AsyncStorage.removeItem("cartStoreId");
    setCart(null);
    setCartStoreId("");
  }

  async function authedFetch(path: string, init: RequestInit = {}, retry = true): Promise<Response> {
    const headers: Record<string, string> = {
      ...(init.headers as Record<string, string>),
      "Content-Type": "application/json",
    };
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    const res = await resilientFetch(`${API}${path}`, { ...init, headers });
    if (res.status !== 401 || !retry || !refreshToken) return res;

    const refreshRes = await resilientFetch(`${API}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    if (!refreshRes.ok) {
      await clearTokens();
      setScreen("login");
      return res;
    }
    await saveTokens((await refreshRes.json()) as AuthResponse);
    return authedFetch(path, init, false);
  }

  function applyCartBody(body: unknown) {
    const itemsRaw = pick<unknown[]>(body, "items", "Items") ?? [];
    const items = itemsRaw.map(normalizeCartItem);
    const apiSubtotal = num(body, "subtotal", "Subtotal");
    const computedSubtotal = items.reduce((sum, item) => {
      const unit = item.discountedUnitPrice && item.discountedUnitPrice > 0 ? item.discountedUnitPrice : item.unitPrice;
      return sum + unit * item.quantity;
    }, 0);
    const next: CartState = {
      cartId: str(body, "cartId", "CartId"),
      storeId: str(body, "storeId", "StoreId"),
      storeName: str(body, "storeName", "StoreName"),
      items,
      subtotal: apiSubtotal > 0 ? apiSubtotal : computedSubtotal,
    };
    setCart(next);
    if (next.storeId) {
      setCartStoreId(next.storeId);
      void AsyncStorage.setItem("cartStoreId", next.storeId);
    }
    return next;
  }

  async function refreshSavedState() {
    try {
      await loadStockWatches();

      const storeId = (await AsyncStorage.getItem("cartStoreId")) ?? cartStoreId;
      if (storeId) {
        const cartRes = await authedFetch(`/api/customer/cart?storeId=${storeId}`, { method: "GET" });
        if (cartRes.ok) {
          applyCartBody(await cartRes.json().catch(() => ({})));
        }
      }
    } catch {
      // Non-blocking — offer cards still update after each add action.
    }
  }

  async function loadStockWatches() {
    try {
      const res = await authedFetch(`/api/customer/stock-watches`, { method: "GET" });
      if (!res.ok) return;
      const body = await res.json().catch(() => ({}));
      const itemsRaw = pick<unknown[]>(body, "items", "Items") ?? [];
      const ids = new Set(
        itemsRaw.map((item) => str(item, "productId", "ProductId")).filter(Boolean)
      );
      setStockWatchProductIds(ids);
    } catch {
      // Non-blocking.
    }
  }

  async function watchStock(productId: string) {
    setLoading(true);
    setError(null);
    try {
      const granted = await ensureNotificationPermission();
      if (!granted) {
        Alert.alert(
          "Notifications needed",
          "Allow notifications so we can alert you when this item is back in stock.",
          [
            { text: "Not now", style: "cancel" },
            { text: "Open Settings", onPress: () => void openAppSettings() },
          ]
        );
      } else {
        await registerForPushNotifications(authedFetch).catch(() => null);
      }

      const res = await authedFetch(`/api/customer/stock-watches`, {
        method: "POST",
        body: JSON.stringify({ productId }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.message ?? body?.title ?? `Could not set alert (${res.status})`);
        return;
      }
      const itemsRaw = pick<unknown[]>(body, "items", "Items") ?? [];
      setStockWatchProductIds(
        new Set(itemsRaw.map((item) => str(item, "productId", "ProductId")).filter(Boolean))
      );
      setNotice("We’ll notify you when this is back in stock.");
    } catch (err) {
      setError(describeCaughtError(err));
    } finally {
      setLoading(false);
    }
  }

  async function unwatchStock(productId: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(`/api/customer/stock-watches/${productId}`, { method: "DELETE" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.message ?? `Could not remove alert (${res.status})`);
        return;
      }
      const itemsRaw = pick<unknown[]>(body, "items", "Items") ?? [];
      setStockWatchProductIds(
        new Set(itemsRaw.map((item) => str(item, "productId", "ProductId")).filter(Boolean))
      );
      setNotice("Stock alert removed.");
    } catch (err) {
      setError(describeCaughtError(err));
    } finally {
      setLoading(false);
    }
  }

  function normalizeEnquiry(raw: unknown) {
    const statusRaw = pick<string | number>(raw, "status", "Status");
    const statusKey = statusRaw == null ? "" : String(statusRaw);
    const statusLabel =
      statusKey === "0" || statusKey === "Open"
        ? "Open"
        : statusKey === "1" || statusKey === "Answered"
          ? "Answered"
          : statusKey === "2" || statusKey === "Closed"
            ? "Closed"
            : statusKey || "Open";
    return {
      enquiryId: str(raw, "enquiryId", "EnquiryId"),
      storeId: str(raw, "storeId", "StoreId"),
      storeName: str(raw, "storeName", "StoreName"),
      subject: str(raw, "subject", "Subject"),
      message: str(raw, "message", "Message"),
      status: statusLabel,
      ownerReply: str(raw, "ownerReply", "OwnerReply") || undefined,
      createdAtUtc: str(raw, "createdAtUtc", "CreatedAtUtc"),
    };
  }

  async function loadEnquiriesScreen(prefillStoreId?: string, keepProductContext = false) {
    if (!keepProductContext) {
      setEnquiryProduct(null);
      setEnquirySubject("");
      setEnquiryMessage("");
    }
    setLoading(true);
    setError(null);
    try {
      const [enqRes, storesRes] = await Promise.all([
        authedFetch(`/api/customer/enquiries`, { method: "GET" }),
        authedFetch(`/api/customer/stores`, { method: "GET" }),
      ]);
      if (enqRes.ok) {
        const body = await enqRes.json().catch(() => []);
        setMyEnquiries((Array.isArray(body) ? body : []).map(normalizeEnquiry));
      }
      if (storesRes.ok) {
        const body = await storesRes.json().catch(() => []);
        const stores = (Array.isArray(body) ? body : []).map(normalizeStore);
        setEnquiryStores(stores);
        const preferred =
          prefillStoreId ||
          selectedStore?.storeId ||
          cartStoreId ||
          stores[0]?.storeId ||
          "";
        if (preferred) setEnquiryStoreId(preferred);
      }
      setScreen("enquiries");
    } catch (err) {
      setError(describeCaughtError(err));
    } finally {
      setLoading(false);
    }
  }

  async function enquireAboutProduct() {
    if (!productDetails) return;
    const offer =
      productDetails.offers.find((o) => o.availableQuantity > 0) ?? productDetails.offers[0];
    setEnquiryProduct({
      productId: productDetails.productId,
      productName: productDetails.productName,
      category: productDetails.category,
      barcode: productDetails.barcode,
      sku: productDetails.sku,
      storeId: offer?.storeId,
      storeName: offer?.storeName,
    });
    setEnquirySubject(`About ${productDetails.productName}`);
    setEnquiryMessage("");
    await loadEnquiriesScreen(offer?.storeId, true);
  }

  async function submitEnquiry() {
    if (!enquiryStoreId) {
      setError("Choose a store.");
      return;
    }
    if (!enquiryMessage.trim()) {
      setError(enquiryProduct ? "Type your question about this product." : "Enter a subject and message.");
      return;
    }
    if (!enquiryProduct && !enquirySubject.trim()) {
      setError("Enter a subject and message.");
      return;
    }
    const productBlock = enquiryProduct
      ? [
          `Product: ${enquiryProduct.productName}`,
          enquiryProduct.category ? `Category: ${enquiryProduct.category}` : "",
          enquiryProduct.barcode ? `Barcode: ${enquiryProduct.barcode}` : "",
          enquiryProduct.sku ? `SKU: ${enquiryProduct.sku}` : "",
          enquiryProduct.storeName ? `Store: ${enquiryProduct.storeName}` : "",
          "",
        ]
          .filter((line) => line !== "")
          .join("\n")
      : "";
    const message = productBlock
      ? `${productBlock}\n${enquiryMessage.trim()}`
      : enquiryMessage.trim();
    const subject = enquiryProduct
      ? `About ${enquiryProduct.productName}`
      : enquirySubject.trim();
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(`/api/customer/enquiries`, {
        method: "POST",
        body: JSON.stringify({
          storeId: enquiryStoreId,
          subject,
          message,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.message ?? body?.title ?? `Could not send (${res.status})`);
        return;
      }
      setEnquirySubject("");
      setEnquiryMessage("");
      setEnquiryProduct(null);
      setNotice("Enquiry sent — the store will reply here.");
      const listRes = await authedFetch(`/api/customer/enquiries`, { method: "GET" });
      if (listRes.ok) {
        const list = await listRes.json().catch(() => []);
        setMyEnquiries((Array.isArray(list) ? list : []).map(normalizeEnquiry));
      }
    } catch (err) {
      setError(describeCaughtError(err));
    } finally {
      setLoading(false);
    }
  }

  async function login() {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await resilientFetch(`${API}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.message ?? describeHttpError(res.status, `Login failed (${res.status})`));
        return;
      }
      await saveTokens(body);
      setScreen("home");
      setNotice("Welcome back.");
      void refreshSavedState();
    } catch (err) {
      setError(describeCaughtError(err));
    } finally {
      setLoading(false);
    }
  }

  async function register() {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      if (!fullName.trim()) {
        setError("Enter your full name.");
        return;
      }
      if (password.length < 8) {
        setError("Password must be at least 8 characters and include upper, lower, and a number.");
        return;
      }
      const res = await fetch(`${API}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
          fullName: fullName.trim(),
          phoneNumber: phoneNumber.trim() || null,
          role: "Customer",
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.message ?? `Sign up failed (${res.status})`);
        return;
      }
      await saveTokens(body as AuthResponse);
      setPassword("");
      setScreen("home");
      setNotice("Account created. Welcome to Inficart.");
      void refreshSavedState();
    } finally {
      setLoading(false);
    }
  }

  async function forgotPassword() {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`${API}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.message ?? `Forgot password failed (${res.status})`);
        return;
      }
      setNotice(body?.message ?? "If the email exists, reset link sent.");
      setScreen("login");
    } finally {
      setLoading(false);
    }
  }

  async function logout() {
    setLoading(true);
    setError(null);
    try {
      if (refreshToken) {
        try {
          await fetch(`${API}/api/auth/revoke`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
            },
            body: JSON.stringify({ refreshToken }),
          });
        } catch {
          // Still sign out locally if revoke fails.
        }
      }
      await clearTokens();
      setScreen("login");
      setNotice("Signed out.");
    } finally {
      setLoading(false);
    }
  }

  function confirmDeleteAccount() {
    Alert.alert(
      "Delete account?",
      "This permanently removes your login and cart. Past orders are kept for stores. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete account", style: "destructive", onPress: () => void deleteAccount() },
      ]
    );
  }

  async function deleteAccount() {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await authedFetch(`/api/auth/me`, { method: "DELETE" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError((body as { message?: string })?.message ?? `Could not delete account (${res.status})`);
        return;
      }
      await clearTokens();
      setScreen("login");
      setNotice("Your account has been deleted.");
    } finally {
      setLoading(false);
    }
  }

  async function loadHomeBanners() {
    try {
      const res = await authedFetch(`/api/customer/banners`, { method: "GET" });
      if (!res.ok) return;
      const body = await res.json().catch(() => []);
      const rows = Array.isArray(body) ? body : [];
      setHomeBanners(
        rows
          .map((raw: unknown) => {
            const linked =
              pick<{ productId?: string; ProductId?: string }[]>(raw, "linkedProducts", "LinkedProducts") ?? [];
            const idsFromLinked = linked
              .map((p) => String(p.productId ?? p.ProductId ?? ""))
              .filter(Boolean);
            const idsRaw = pick<unknown[]>(raw, "productIds", "ProductIds") ?? [];
            const idsFromArray = idsRaw.map((x) => String(x)).filter(Boolean);
            const legacy = str(raw, "productId", "ProductId");
            const productIds =
              idsFromLinked.length > 0
                ? idsFromLinked
                : idsFromArray.length > 0
                  ? idsFromArray
                  : legacy
                    ? [legacy]
                    : [];
            return {
              bannerId: str(raw, "bannerId", "BannerId"),
              storeId: str(raw, "storeId", "StoreId"),
              storeName: str(raw, "storeName", "StoreName"),
              imageUrl: str(raw, "imageUrl", "ImageUrl"),
              title: str(raw, "title", "Title") || undefined,
              productIds,
            };
          })
          .filter((b: PromoBannerItem) => Boolean(b.bannerId && b.imageUrl))
      );
    } catch {
      /* non-blocking */
    }
  }

  async function loadHome(page = 1, append = false) {
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(`/api/customer/home?page=${page}&pageSize=${PAGE_SIZE}`, { method: "GET" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(`Home load failed (${res.status})`);
        return;
      }
      const parsed = parsePagedOffers(body, append ? homeItems : []);
      setHomeItems(parsed.items);
      setHomePage(parsed.page || page);
      setHomeHasMore(parsed.hasNext);
    } finally {
      setLoading(false);
    }
  }

  async function loadDeals(page = 1, append = false) {
    try {
      const res = await authedFetch(`/api/customer/deals?page=${page}&pageSize=${PAGE_SIZE}`, { method: "GET" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return;
      const parsed = parsePagedOffers(body, append ? dealItems : []);
      setDealItems(parsed.items);
      setDealPage(parsed.page || page);
      setDealHasMore(parsed.hasNext);
    } catch {
      /* non-blocking */
    }
  }

  async function openStoreCatalog(storeId: string, storeName: string, productIds: string[] = []) {
    setStoreCatalogStoreId(storeId);
    setStoreCatalogStoreName(storeName || "Store");
    setStoreCatalogProductIds(productIds);
    setStoreCatalogLinkedOnly(productIds.length > 0);
    setStoreCatalogItems([]);
    setScreen("storeCatalog");
    await loadStoreCatalog(storeId, productIds, 1, false);
  }

  async function loadStoreCatalog(
    storeId: string,
    productIds: string[],
    page = 1,
    append = false
  ) {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });
      for (const id of productIds) {
        params.append("productIds", id);
      }
      const res = await authedFetch(
        `/api/customer/stores/${storeId}/products?${params.toString()}`,
        { method: "GET" }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(`Could not load store products (${res.status})`);
        return;
      }
      const parsed = parsePagedOffers(body, append ? storeCatalogItems : []);
      setStoreCatalogItems(parsed.items);
      setStoreCatalogPage(parsed.page || page);
      setStoreCatalogHasMore(parsed.hasNext);
    } finally {
      setLoading(false);
    }
  }

  function onBannerPress(banner: PromoBannerItem) {
    const ids = banner.productIds ?? [];
    if (ids.length === 1) {
      setStoreCatalogStoreId("");
      setStoreCatalogProductIds([]);
      void loadProduct(ids[0]);
      return;
    }
    void openStoreCatalog(banner.storeId, banner.storeName, ids);
  }

  async function loadImperfectSale(page = 1, append = false) {
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(`/api/customer/imperfect-sale?page=${page}&pageSize=${PAGE_SIZE}`, { method: "GET" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(`Imperfect Sale load failed (${res.status})`);
        return;
      }
      const parsed = parsePagedOffers(body, append ? imperfectSaleItems : []);
      setImperfectSaleItems(parsed.items);
      setImperfectPage(parsed.page || page);
      setImperfectHasMore(parsed.hasNext);
      if (!append) {
        setNotice(`${parsed.total || parsed.items.length} imperfect-sale item${parsed.total === 1 ? "" : "s"}`);
      }
    } finally {
      setLoading(false);
    }
  }

  async function loadCategories() {
    try {
      const res = await authedFetch(`/api/customer/categories`, { method: "GET" });
      const body = await res.json().catch(() => []);
      if (!res.ok) return;
      const rows = (Array.isArray(body) ? body : []).map((row) => ({
        name: str(row, "name", "Name"),
        offerCount: num(row, "offerCount", "OfferCount"),
      })).filter((c) => c.name);
      setCategories(rows);
    } catch {
      // Non-blocking.
    }
  }

  async function runSearch(page = 1, append = false, term = search, category = selectedCategory) {
    if (!term.trim() && !category) {
      setError("Enter a product name or pick a category.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });
      if (term.trim()) params.set("q", term.trim());
      if (category) params.set("category", category);
      const res = await authedFetch(`/api/customer/search?${params}`, { method: "GET" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(describeHttpError(res.status, `Search failed (${res.status})`));
        return;
      }
      const parsed = parsePagedOffers(body, append ? searchItems : []);
      setSearchItems(parsed.items);
      setSearchPage(parsed.page || page);
      setSearchHasMore(parsed.hasNext);
      if (!append) {
        if (parsed.items.length === 0) {
          const looksLikeBarcode = /^\d{8,14}$/.test(term.trim());
          setNotice(
            looksLikeBarcode
              ? "No product found for that barcode. Try another scan or search by name."
              : "No matching products. Try a different name or category."
          );
        } else {
          const label = category ? ` in ${category}` : "";
          setNotice(`Found ${parsed.total || parsed.items.length} offer${parsed.total === 1 ? "" : "s"}${label}`);
        }
      }
    } catch (err) {
      setError(describeCaughtError(err));
    } finally {
      setLoading(false);
    }
  }

  async function browseCategory(category: string) {
    const next = selectedCategory === category ? null : category;
    setSearchMode("products");
    setSelectedCategory(next);
    setScreen("search");
    if (next) {
      setSearch("");
      await runSearch(1, false, "", next);
    } else {
      setSearchItems([]);
      setNotice(null);
    }
  }

  async function loadNearbyStores() {
    setLoading(true);
    setError(null);
    try {
      const fix = await getLocationFix({ highAccuracy: false, maxAccuracyMeters: 250 });
      if (!fix.ok) {
        setError(fix.message);
        if (fix.reason === "permission_denied" || fix.reason === "services_disabled") {
          Alert.alert("Location needed", fix.message, [
            { text: "Not now", style: "cancel" },
            { text: "Open Settings", onPress: () => void openAppSettings() },
          ]);
        }
        setNotice("You can still search stores by name or suburb.");
        return;
      }
      const { latitude, longitude } = fix;
      const res = await authedFetch(
        `/api/customer/nearby-stores?latitude=${latitude}&longitude=${longitude}&radiusKm=25`,
        { method: "GET" }
      );
      const body = await res.json().catch(() => []);
      if (!res.ok) {
        setError(describeHttpError(res.status, `Could not load stores (${res.status})`));
        return;
      }
      const stores = (Array.isArray(body) ? body : []).map(normalizeStore);
      setNearbyStores(stores);
      if (stores.length === 0) {
        setNotice("No stores with location data nearby — try searching by suburb.");
      } else {
        const closest = stores[0];
        setNotice(
          closest.distanceKm != null
            ? `Closest: ${closest.name} (${closest.distanceKm.toFixed(1)} km) · ${stores.length} nearby`
            : `${stores.length} store${stores.length === 1 ? "" : "s"} nearby`
        );
      }
    } catch (err) {
      setError(describeCaughtError(err));
    } finally {
      setLoading(false);
    }
  }

  async function searchStores(query?: string) {
    setLoading(true);
    setError(null);
    try {
      const q = (query ?? storeSearch).trim();
      const res = await authedFetch(`/api/customer/stores?q=${encodeURIComponent(q)}`, { method: "GET" });
      const body = await res.json().catch(() => []);
      if (!res.ok) {
        setError(`Store search failed (${res.status})`);
        return;
      }
      const stores = (Array.isArray(body) ? body : []).map(normalizeStore);
      setStoreSearchResults(stores);
      setNotice(
        q
          ? `${stores.length} supermarket${stores.length === 1 ? "" : "s"} matching “${q}”`
          : `${stores.length} supermarket${stores.length === 1 ? "" : "s"} found`
      );
    } finally {
      setLoading(false);
    }
  }

  async function openStoreDetails(storeId: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(`/api/customer/stores/${storeId}`, { method: "GET" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(`Could not load store (${res.status})`);
        return;
      }
      setSelectedStore(normalizeStore(body));
      setScreen("storeDetails");
    } finally {
      setLoading(false);
    }
  }

  async function loadProduct(productId: string) {
    setLoading(true);
    setError(null);
    setSelectedProductId(productId);
    try {
      const res = await authedFetch(`/api/customer/products/${productId}`, { method: "GET" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setProductDetails(null);
        setError(
          res.status === 404
            ? "This product is no longer available."
            : describeHttpError(res.status, `Product load failed (${res.status})`)
        );
        return;
      }
      const offersRaw = pick<unknown[]>(body, "offers", "Offers") ?? [];
      setProductDetails({
        productId: str(body, "productId", "ProductId"),
        productName: str(body, "productName", "ProductName", "name", "Name"),
        description: str(body, "description", "Description") || undefined,
        category: str(body, "category", "Category"),
        unitPrice: num(body, "unitPrice", "UnitPrice"),
        imageUrl: str(body, "imageUrl", "ImageUrl") || undefined,
        barcode: str(body, "barcode", "Barcode") || undefined,
        sku: str(body, "sku", "Sku") || undefined,
        nutritionSummary: str(body, "nutritionSummary", "NutritionSummary") || undefined,
        offers: offersRaw.map(normalizeOffer),
      });
      if (screen !== "product") setProductReturnScreen(screen);
      setScreen("product");
    } catch (err) {
      reportCrash(err, { screen: "product" });
      setError(describeCaughtError(err));
    } finally {
      setLoading(false);
    }
  }

  async function addToCart(productId: string, quantity = 1) {
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(`/api/customer/cart/items`, {
        method: "POST",
        body: JSON.stringify({ productId, quantity }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 403) {
          setError("Shopping list requires a customer account. Register or sign in as a customer (not store owner).");
          return;
        }
        const message = String(body?.message ?? body?.title ?? "");
        if (/not enough stock|out of stock/i.test(message)) {
          setError("This item is out of stock right now.");
          return;
        }
        setError(message || `Add to cart failed (${res.status})`);
        return;
      }
      applyCartBody(body);
      setNotice("Added to your list");
    } finally {
      setLoading(false);
    }
  }

  async function updateCartQuantity(productId: string, quantity: number) {
    if (quantity <= 0) return removeFromCart(productId);
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(`/api/customer/cart/items`, {
        method: "PUT",
        body: JSON.stringify({ productId, quantity }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.message ?? `Update failed (${res.status})`);
        return;
      }
      applyCartBody(body);
    } finally {
      setLoading(false);
    }
  }

  async function removeFromCart(productId: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(`/api/customer/cart/items/${productId}`, { method: "DELETE" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.message ?? `Remove failed (${res.status})`);
        return;
      }
      const next = applyCartBody(body);
      if (next.items.length === 0) setNotice("Your list is empty.");
    } finally {
      setLoading(false);
    }
  }

  async function openCart() {
    if (!cartStoreId) {
      setScreen("shoppingList");
      setError("Add a product first to start your list.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(`/api/customer/cart?storeId=${cartStoreId}`, { method: "GET" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(`Shopping list load failed (${res.status})`);
        setScreen("shoppingList");
        return;
      }
      applyCartBody(body);
      await loadFulfillmentOptions(cartStoreId);
      await loadAddresses();
      await loadWallet();
      setScreen("shoppingList");
    } finally {
      setLoading(false);
    }
  }

  async function loadProfile() {
    try {
      const res = await authedFetch(`/api/auth/me`, { method: "GET" });
      if (!res.ok) return;
      const body = await res.json().catch(() => ({}));
      const profile = normalizeAccountProfile(body);
      setAccountProfile(profile);
      setProfileFullName(profile.fullName);
      setProfilePhone(profile.phoneNumber ?? "");
      setEmail(profile.email);
    } catch {
      /* non-blocking */
    }
  }

  async function saveProfile() {
    if (!profileFullName.trim()) {
      setError("Name is required.");
      return;
    }
    const phoneError = profilePhone.trim() ? phoneValidationMessage(profilePhone) : null;
    if (phoneError) {
      setError(phoneError);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(`/api/auth/me`, {
        method: "PUT",
        body: JSON.stringify({
          fullName: profileFullName.trim(),
          phoneNumber: profilePhone.trim() || null,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.title ?? body?.message ?? `Could not save profile (${res.status})`);
        return;
      }
      const profile = normalizeAccountProfile(body);
      setAccountProfile(profile);
      setProfileFullName(profile.fullName);
      setProfilePhone(profile.phoneNumber ?? "");
      setEditingProfile(false);
      setNotice("Profile updated.");
    } finally {
      setLoading(false);
    }
  }

  async function loadAddresses(opts?: { autoSelectForCheckout?: boolean }) {
    try {
      const res = await authedFetch(`/api/customer/addresses`, { method: "GET" });
      if (!res.ok) return;
      const body = await res.json().catch(() => []);
      const list = (Array.isArray(body) ? body : []).map(normalizeAddress);
      setSavedAddresses(list);
      if (opts?.autoSelectForCheckout === false) return;
      const preferred =
        (selectedAddressId ? list.find((a) => a.addressId === selectedAddressId) : null) ??
        list.find((a) => a.isDefault) ??
        list[0];
      if (preferred && !deliveryLine1.trim()) {
        applyAddressToForm(preferred);
      }
    } catch {
      // Non-blocking — inline address entry still works.
    }
  }

  function applyAddressToForm(address: NormalizedAddress) {
    setSelectedAddressId(address.addressId);
    setAddressLabel(address.label);
    setDeliveryLine1(address.line1);
    setDeliveryLine2(address.line2 ?? "");
    setDeliveryCity(address.city);
    setDeliveryPostal(address.postalCode);
    setDeliveryPhone(address.phone ?? "");
    setDeliveryLat(address.latitude ?? null);
    setDeliveryLng(address.longitude ?? null);
    setEditingAddressId(null);
    setShowAddressForm(false);
    setAccountShowAddressForm(false);
    setSaveAddressAsDefault(address.isDefault);
  }

  function startNewAddress(forAccount = false) {
    setEditingAddressId(null);
    if (!forAccount) setSelectedAddressId(null);
    setAddressLabel("Home");
    setDeliveryLine1("");
    setDeliveryLine2("");
    setDeliveryCity("");
    setDeliveryPostal("");
    setDeliveryPhone("");
    setDeliveryLat(null);
    setDeliveryLng(null);
    setSaveAddressAsDefault(savedAddresses.length === 0);
    if (forAccount) {
      setAccountShowAddressForm(true);
      setShowAddressForm(false);
    } else {
      setShowAddressForm(true);
      setAccountShowAddressForm(false);
    }
  }

  function startEditAddress(address: NormalizedAddress, forAccount = false) {
    applyAddressToForm(address);
    setEditingAddressId(address.addressId);
    if (forAccount) {
      setAccountShowAddressForm(true);
      setShowAddressForm(false);
    } else {
      setShowAddressForm(true);
      setAccountShowAddressForm(false);
    }
  }

  async function saveCurrentAddress() {
    const phoneError = phoneValidationMessage(deliveryPhone);
    if (!deliveryLine1.trim() || !deliveryCity.trim() || !deliveryPostal.trim()) {
      setError("Street, city, and postcode are required to save an address.");
      return;
    }
    if (phoneError) {
      setError(phoneError);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const payload = {
        label: addressLabel.trim() || "Home",
        line1: deliveryLine1.trim(),
        line2: deliveryLine2.trim() || null,
        city: deliveryCity.trim(),
        postalCode: deliveryPostal.trim(),
        phone: deliveryPhone.trim(),
        latitude: deliveryLat,
        longitude: deliveryLng,
        isDefault: saveAddressAsDefault,
      };
      const res = await authedFetch(
        editingAddressId ? `/api/customer/addresses/${editingAddressId}` : `/api/customer/addresses`,
        {
          method: editingAddressId ? "PUT" : "POST",
          body: JSON.stringify(payload),
        }
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.message ?? body?.title ?? `Could not save address (${res.status})`);
        return;
      }
      const saved = normalizeAddress(body);
      setNotice(editingAddressId ? "Address updated." : "Address saved.");
      setShowAddressForm(false);
      setAccountShowAddressForm(false);
      setEditingAddressId(null);
      await loadAddresses();
      if (screen === "shoppingList") applyAddressToForm(saved);
    } finally {
      setLoading(false);
    }
  }

  async function deleteAddress(addressId: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(`/api/customer/addresses/${addressId}`, { method: "DELETE" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body?.message ?? `Could not delete address (${res.status})`);
        return;
      }
      if (selectedAddressId === addressId) {
        setSelectedAddressId(null);
      }
      setNotice("Address deleted.");
      await loadAddresses();
    } finally {
      setLoading(false);
    }
  }

  async function loadFulfillmentOptions(
    storeId: string,
    opts?: { lat?: number | null; lng?: number | null; preserveSelection?: boolean }
  ) {
    const params = new URLSearchParams({ storeId });
    if (opts?.lat != null && opts?.lng != null) {
      params.set("lat", String(opts.lat));
      params.set("lng", String(opts.lng));
    }
    const res = await authedFetch(`/api/customer/fulfillment-options?${params.toString()}`, { method: "GET" });
    if (!res.ok) return;
    const body = await res.json().catch(() => ({}));
    const optionsRaw = pick<unknown[]>(body, "options", "Options") ?? [];
    const options = optionsRaw.map(normalizeFulfillmentOption);
    setFulfillmentOptions(options);
    if (!opts?.preserveSelection) {
      const firstAvailable = options.find((o) => o.available);
      if (firstAvailable) {
        setFulfillmentType(firstAvailable.type);
        setPaymentMethod(firstAvailable.allowedPaymentMethods[0] ?? 0);
      }
    }
  }

  async function useMyLocationForDelivery() {
    setLocatingDelivery(true);
    setError(null);
    try {
      const fix = await getLocationFix({ highAccuracy: true, maxAccuracyMeters: 120 });
      if (!fix.ok) {
        if (fix.reason === "inaccurate") {
          setNotice(fix.message);
          // Still allow using the fix if we can get a weaker reading for radius checks.
          const weak = await getLocationFix({ highAccuracy: true, maxAccuracyMeters: 5000 });
          if (weak.ok) {
            setDeliveryLat(weak.latitude);
            setDeliveryLng(weak.longitude);
          } else {
            setError(fix.message);
          }
        } else {
          setError(fix.message);
          if (fix.reason === "permission_denied" || fix.reason === "services_disabled") {
            Alert.alert("Location needed", fix.message, [
              { text: "Not now", style: "cancel" },
              { text: "Open Settings", onPress: () => void openAppSettings() },
            ]);
          }
        }
        return;
      }

      const { latitude, longitude } = fix;
      setDeliveryLat(latitude);
      setDeliveryLng(longitude);

      try {
        const places = await Location.reverseGeocodeAsync({ latitude, longitude });
        const place = places[0];
        if (place) {
          const line1 = [place.streetNumber, place.street].filter(Boolean).join(" ").trim();
          if (line1) setDeliveryLine1(line1);
          if (place.city) setDeliveryCity(place.city);
          if (place.postalCode) setDeliveryPostal(place.postalCode);
        }
      } catch {
        setNotice("Location captured — enter street details if the address looks wrong.");
        return;
      }

      setNotice("Location captured — check your address looks correct.");
    } catch (err) {
      setError(describeCaughtError(err));
    } finally {
      setLocatingDelivery(false);
    }
  }

  async function placeOrder() {
    if (!cartStoreId) {
      setError("Add products to your list first.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      let plannedPickupAtUtc: string | null = null;
      if (fulfillmentType === 0) {
        const planned = new Date(`${pickupDate}T${pickupTime}:00`);
        if (Number.isNaN(planned.getTime())) {
          setError("Enter a valid pickup date and time.");
          return;
        }
        plannedPickupAtUtc = planned.toISOString();
      } else {
        if (!deliveryLine1.trim() || !deliveryCity.trim() || !deliveryPostal.trim()) {
          setError("Enter your delivery address.");
          return;
        }
        const phoneError = phoneValidationMessage(deliveryPhone);
        if (phoneError) {
          setError(phoneError);
          return;
        }
        if (deliveryLat == null || deliveryLng == null) {
          setError('Tap "Use my location" so we can confirm delivery is in range.');
          return;
        }
      }

      const res = await authedFetch(`/api/customer/orders`, {
        method: "POST",
        body: JSON.stringify({
          storeId: cartStoreId,
          fulfillmentType,
          paymentMethod,
          plannedPickupAtUtc,
          deliveryAddress:
            fulfillmentType === 0
              ? null
              : {
                  line1: deliveryLine1.trim(),
                  line2: deliveryLine2.trim() || null,
                  city: deliveryCity.trim(),
                  postalCode: deliveryPostal.trim(),
                  phone: deliveryPhone.trim(),
                  latitude: deliveryLat,
                  longitude: deliveryLng,
                },
          customerNotes: pickupNotes.trim() || null,
          useWalletCredit,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.message ?? body?.title ?? `Checkout failed (${res.status})`);
        return;
      }
      const order = normalizeOrder(body);
      setLastOrder(order);
      setCart(null);
      setCartStoreId("");
      void AsyncStorage.removeItem("cartStoreId");
      void loadWallet();
      if (order.paymentRequired) {
        setNotice("Order placed — pay online now to confirm your delivery.");
      } else if (fulfillmentType === 0) {
        setNotice("Store notified — pay when you collect.");
      } else {
        setNotice("Order placed — the store will prepare your delivery.");
      }
      setScreen("scheduleConfirm");
    } finally {
      setLoading(false);
    }
  }

  async function syncOrderPaymentStatus(orderId: string, opts?: { cancelled?: boolean }) {
    const refreshed = await refreshOrder(authedFetch, orderId);
    const normalized = normalizeOrder(refreshed);
    setLastOrder((current) => (current?.orderId === orderId ? normalized : current));
    setMyOrders((prev) => prev.map((order) => (order.orderId === orderId ? normalized : order)));
    if (normalized.paymentStatus === 2) {
      setNotice("Payment received. The store will prepare your order.");
      setError(null);
    } else if (normalized.paymentStatus === 3) {
      setError("Payment failed. You can try again.");
    } else if (opts?.cancelled) {
      setNotice("Payment cancelled. Your order is saved — you can pay anytime from My orders.");
      setError(null);
    }
    return normalized;
  }

  async function payForOrder(orderId: string) {
    setLoading(true);
    setError(null);
    try {
      if (Platform.OS !== "web") {
        const outcome = await presentNativePayment(authedFetch, orderId, {
          customerEmail: email.trim() || undefined,
        });
        if (outcome === "cancelled") {
          setNotice("Payment cancelled. Your order is saved — you can pay anytime from My orders.");
          setError(null);
          await syncOrderPaymentStatus(orderId, { cancelled: true });
        } else {
          await syncOrderPaymentStatus(orderId);
        }
        return;
      }

      // Web fallback: hosted Stripe Checkout
      const redirectUrl = Linking.createURL("payment");
      const successUrl = Linking.createURL("payment/success", { queryParams: { orderId } });
      const cancelUrl = Linking.createURL("payment/cancel", { queryParams: { orderId } });
      const checkout = await createOrderCheckout(authedFetch, orderId, successUrl, cancelUrl);
      const result = await WebBrowser.openAuthSessionAsync(checkout.checkoutUrl, redirectUrl);
      if (result.type === "success") {
        const cancelled = (result.url ?? "").includes("payment/cancel");
        if (cancelled) {
          setNotice("Payment cancelled. Your order is saved — you can pay anytime from My orders.");
          setError(null);
        }
        await syncOrderPaymentStatus(orderId, { cancelled });
      } else if (result.type === "cancel" || result.type === "dismiss") {
        setNotice("Payment cancelled. Your order is saved — you can pay anytime from My orders.");
        setError(null);
        await syncOrderPaymentStatus(orderId, { cancelled: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start payment.");
    } finally {
      setLoading(false);
    }
  }

  async function loadMyOrders() {
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(`/api/customer/orders`, { method: "GET" });
      const body = await res.json().catch(() => []);
      if (!res.ok) {
        setError(describeHttpError(res.status, `Could not load orders (${res.status})`));
        return;
      }
      setMyOrders((Array.isArray(body) ? body : []).map(normalizeOrder));
      setScreen("pickupVisits");
    } catch (err) {
      setError(describeCaughtError(err));
    } finally {
      setLoading(false);
    }
  }

  async function openOrderDetails(orderId: string) {
    setLoading(true);
    setError(null);
    try {
      const body = await refreshOrder(authedFetch, orderId);
      const order = normalizeOrder(body);
      setLastOrder(order);
      setScreen("orderDetails");
    } catch (err) {
      setError(describeCaughtError(err));
    } finally {
      setLoading(false);
    }
  }

  async function cancelOrder(orderId: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(`/api/customer/orders/${orderId}/cancel`, { method: "POST" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.message ?? body?.title ?? describeHttpError(res.status, `Cancel failed (${res.status})`));
        return;
      }
      const order = normalizeOrder(body);
      setLastOrder(order);
      setMyOrders((prev) => prev.map((o) => (o.orderId === order.orderId ? order : o)));
      setNotice("Order cancelled.");
      setScreen("orderDetails");
    } catch (err) {
      setError(describeCaughtError(err));
    } finally {
      setLoading(false);
    }
  }

  async function loadWallet() {
    try {
      const res = await authedFetch("/api/customer/wallet", { method: "GET" });
      if (!res.ok) return;
      const body = await res.json().catch(() => ({}));
      setWalletBalance(num(body, "balance", "Balance"));
    } catch {
      /* non-blocking */
    }
  }

  async function requestReturn(orderId: string, refundToWallet: boolean) {
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(`/api/customer/orders/${orderId}/return`, {
        method: "POST",
        body: JSON.stringify({ refundToWallet }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.message ?? body?.title ?? describeHttpError(res.status, `Return failed (${res.status})`));
        return;
      }
      const order = normalizeOrder(body);
      setLastOrder(order);
      setMyOrders((prev) => prev.map((o) => (o.orderId === order.orderId ? order : o)));
      await loadWallet();
      setNotice(
        refundToWallet
          ? "Return complete — credit was added to your wallet."
          : "Return requested — the store will process a bank/card refund."
      );
      setScreen("orderDetails");
    } catch (err) {
      setError(describeCaughtError(err));
    } finally {
      setLoading(false);
    }
  }

  async function enableNotifications() {
    setLoading(true);
    setError(null);
    try {
      const granted = await ensureNotificationPermission();
      if (!granted) {
        Alert.alert(
          "Notifications blocked",
          "Enable notifications in Settings to get order updates.",
          [
            { text: "Not now", style: "cancel" },
            { text: "Open Settings", onPress: () => void openAppSettings() },
          ]
        );
        return;
      }
      const token = await registerForPushNotifications(authedFetch);
      setNotice(token ? "Notifications enabled — you’ll get order updates." : "Permission granted (push token unavailable on this device).");
    } catch (err) {
      setError(describeCaughtError(err));
    } finally {
      setLoading(false);
    }
  }

  async function loadPickupVisits() {
    await loadMyOrders();
  }

  function onBarcodeScanned(value: string) {
    const code = value.replace(/\D/g, "");
    setSearchMode("products");
    setSearch(code);
    setScreen("search");
    void runSearch(1, false, code);
  }

  function submitCatalogSearch() {
    setScreen("search");
    if (searchMode === "stores") {
      void searchStores(storeSearch);
      return;
    }
    setSelectedCategory(null);
    void runSearch(1, false, search, null);
  }

  const currentList = useMemo(() => {
    const items =
      screen === "home"
        ? homeItems
        : screen === "deals"
          ? dealItems
          : screen === "imperfectSale"
            ? imperfectSaleItems
            : screen === "search"
              ? searchItems
              : screen === "storeCatalog"
                ? storeCatalogItems
                : [];
    return groupCatalogOffers(items);
  }, [screen, homeItems, dealItems, imperfectSaleItems, searchItems, storeCatalogItems]);

  const listHasMore =
    screen === "home"
      ? homeHasMore
      : screen === "deals"
        ? dealHasMore
        : screen === "imperfectSale"
          ? imperfectHasMore
          : screen === "search"
            ? searchHasMore
            : screen === "storeCatalog"
              ? storeCatalogHasMore
              : false;
  const listPage =
    screen === "home"
      ? homePage
      : screen === "deals"
        ? dealPage
        : screen === "imperfectSale"
          ? imperfectPage
          : screen === "search"
            ? searchPage
            : screen === "storeCatalog"
              ? storeCatalogPage
              : 1;

  function goBack() {
    if (screen === "product") {
      if (storeCatalogStoreId) setScreen("storeCatalog");
      else setScreen(productReturnScreen);
      return;
    }
    else if (screen === "orderDetails") setScreen("pickupVisits");
    else if (screen === "enquiries") setScreen(enquiryProduct ? "product" : "home");
    else if (screen === "scheduleConfirm") setScreen("home");
    else if (screen === "account") setScreen("home");
    else if (screen === "storeDetails") setScreen("search");
    else if (screen === "storeCatalog") {
      setStoreCatalogStoreId("");
      setStoreCatalogProductIds([]);
      setScreen("home");
    } else setScreen("home");
  }

  const showAuth = screen === "login" || screen === "register" || screen === "forgot";
  const showBottomNav = !showAuth && NAV_SCREENS.includes(screen);

  const bestOffer = productDetails?.offers.find((o) => o.availableQuantity > 0) ?? productDetails?.offers[0];

  const offerList = (
    <>
      {currentList.length === 0 ? (
        <EmptyState
          message={
            screen === "home"
              ? loading
                ? "Loading products…"
                : "No products in stock right now. Check back soon."
              : screen === "deals"
                ? loading
                  ? "Loading deals…"
                  : "No deals right now. Check back soon."
              : screen === "imperfectSale"
                ? "No imperfect-sale items right now."
                : screen === "storeCatalog"
                  ? storeCatalogLinkedOnly
                    ? "None of the promoted products are in stock right now."
                    : "No products in stock at this store right now."
                  : "Search by name, category, or EAN barcode."
          }
        />
      ) : null}
      {currentList.map((offer) => (
        <OfferCard
          key={`${offer.productId}-${offer.storeId}`}
          name={offer.productName}
          storeName={offer.storeName}
          discountPercent={offer.discountPercent}
          originalPrice={offer.originalPrice}
          discountedPrice={offer.discountedPrice}
          quantity={offer.availableQuantity}
          expiryLabel={offer.expiryLabel}
          isDamaged={offer.isDamaged}
          barcode={offer.barcode}
          sku={offer.sku}
          imageUrl={offer.imageUrl}
          cartQty={cartQtyByProduct.get(offer.productId) ?? 0}
          watching={stockWatchProductIds.has(offer.productId)}
          onDetails={() => void loadProduct(offer.productId)}
          onAddCart={() => void addToCart(offer.productId, 1)}
          onIncrease={() => {
            const qty = cartQtyByProduct.get(offer.productId) ?? 0;
            if (qty >= offer.availableQuantity) return;
            void updateCartQuantity(offer.productId, qty + 1);
          }}
          onDecrease={() =>
            void updateCartQuantity(offer.productId, (cartQtyByProduct.get(offer.productId) ?? 1) - 1)
          }
          onRemove={() => void removeFromCart(offer.productId)}
          onNotifyMe={() =>
            void (stockWatchProductIds.has(offer.productId)
              ? unwatchStock(offer.productId)
              : watchStock(offer.productId))
          }
        />
      ))}
      {listHasMore ? (
        <LoadMoreButton
          label={screen === "deals" ? "More deals" : "Load more"}
          disabled={loading}
          onPress={() => {
            const next = listPage + 1;
            if (screen === "home") void loadHome(next, true);
            else if (screen === "deals") void loadDeals(next, true);
            else if (screen === "imperfectSale") void loadImperfectSale(next, true);
            else if (screen === "storeCatalog")
              void loadStoreCatalog(storeCatalogStoreId, storeCatalogProductIds, next, true);
            else void runSearch(next, true);
          }}
        />
      ) : null}
    </>
  );

  if (booting) {
    return (
      <SafeAreaView style={shared.safe}>
        <AmbientBackground />
        <View style={shared.center}>
          <LoadingSpinner />
          <Text style={typography.caption}>Starting Inficart…</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={shared.safe}>
      <AmbientBackground />
      <BarcodeScannerModal visible={scannerOpen} onClose={() => setScannerOpen(false)} onScanned={onBarcodeScanned} />

      {!showAuth ? (
        <AppTopBar
          title={screen === "storeCatalog" && storeCatalogStoreName ? storeCatalogStoreName : screenTitle(screen)}
          subtitle={
            screen === "storeCatalog"
              ? storeCatalogLinkedOnly
                ? "Promoted products"
                : "Store catalog"
              : screenSubtitle(screen)
          }
          onBack={canGoBack(screen) ? goBack : undefined}
          onAccount={
            screen !== "account"
              ? () => setScreen("account")
              : undefined
          }
        />
      ) : null}

      <ScrollView contentContainerStyle={showAuth ? shared.authScroll : shared.feedScroll}>
        {loading ? <LoadingSpinner /> : null}
        {notice ? <StatusBanner type="notice" message={notice} /> : null}
        {error ? <StatusBanner type="error" message={error} /> : null}

        {showAuth ? (
          <>
            <AuthHero />
            <Card>
              <Text style={typography.label}>Account</Text>
              <SectionTitle>{authTitle(screen)}</SectionTitle>
              {screen === "register" ? (
                <Text style={typography.body}>
                  Create your customer account. Password needs 8+ characters with upper, lower, and a number.
                </Text>
              ) : null}
              {screen === "register" ? (
                <PremiumInput value={fullName} onChangeText={setFullName} placeholder="Full name" autoCapitalize="words" />
              ) : null}
              <PremiumInput value={email} onChangeText={setEmail} placeholder="Email" keyboardType="email-address" autoCapitalize="none" />
              {screen === "register" ? (
                <PremiumInput
                  value={phoneNumber}
                  onChangeText={setPhoneNumber}
                  placeholder="Phone (optional)"
                  keyboardType="phone-pad"
                />
              ) : null}
              {screen !== "forgot" ? (
                <PremiumInput value={password} onChangeText={setPassword} placeholder="Password" secureTextEntry />
              ) : null}
              <ButtonRow>
                <PrimaryButton
                  label={screen === "login" ? "Sign in" : screen === "register" ? "Create account" : "Send reset link"}
                  onPress={screen === "login" ? login : screen === "register" ? register : forgotPassword}
                  disabled={loading}
                />
                {screen !== "forgot" ? (
                  <SecondaryButton label={screen === "login" ? "Register" : "Sign in"} onPress={() => setScreen(screen === "login" ? "register" : "login")} />
                ) : (
                  <SecondaryButton label="Back to sign in" onPress={() => setScreen("login")} />
                )}
                {screen === "login" ? <SecondaryButton label="Forgot?" onPress={() => setScreen("forgot")} /> : null}
              </ButtonRow>
            </Card>
          </>
        ) : (
          <ScreenBody>
            {screen === "account" ? (
              <>
                <Card>
                  <SectionTitle>Profile</SectionTitle>
                  {accountProfile ? (
                    editingProfile ? (
                      <>
                        <PremiumInput
                          value={profileFullName}
                          onChangeText={setProfileFullName}
                          placeholder="Full name"
                          autoCapitalize="words"
                        />
                        <PremiumInput
                          value={profilePhone}
                          onChangeText={setProfilePhone}
                          placeholder="Phone (optional)"
                          keyboardType="phone-pad"
                        />
                        <Text style={typography.caption}>Email: {accountProfile.email}</Text>
                        <ButtonRow>
                          <PrimaryButton label="Save profile" onPress={() => void saveProfile()} disabled={loading} />
                          <SecondaryButton
                            label="Cancel"
                            onPress={() => {
                              setEditingProfile(false);
                              setProfileFullName(accountProfile.fullName);
                              setProfilePhone(accountProfile.phoneNumber ?? "");
                            }}
                          />
                        </ButtonRow>
                      </>
                    ) : (
                      <>
                        <Text style={{ ...typography.label, fontSize: 18 }}>{accountProfile.fullName}</Text>
                        <Text style={typography.body}>{accountProfile.email}</Text>
                        <Text style={typography.body}>
                          {accountProfile.phoneNumber ? accountProfile.phoneNumber : "No phone on file"}
                        </Text>
                        <ButtonRow>
                          <SecondaryButton label="Edit profile" onPress={() => setEditingProfile(true)} />
                        </ButtonRow>
                      </>
                    )
                  ) : (
                    <Text style={typography.caption}>Loading profile…</Text>
                  )}
                </Card>

                <Card>
                  <SectionTitle>Saved addresses</SectionTitle>
                  {savedAddresses.length > 0 ? (
                    savedAddresses.map((address) => (
                      <View key={address.addressId} style={{ gap: 6, marginBottom: 12 }}>
                        <Text style={typography.label}>
                          {address.isDefault ? "★ " : ""}
                          {address.label}
                        </Text>
                        <Text style={typography.body}>
                          {address.line1}
                          {address.line2 ? `, ${address.line2}` : ""}
                        </Text>
                        <Text style={typography.body}>
                          {address.city} {address.postalCode}
                        </Text>
                        {address.phone ? <Text style={typography.caption}>{address.phone}</Text> : null}
                        <ButtonRow>
                          <SecondaryButton label="Edit" onPress={() => startEditAddress(address, true)} compact />
                          <SecondaryButton
                            label="Delete"
                            onPress={() =>
                              Alert.alert("Delete address?", "This cannot be undone.", [
                                { text: "Cancel", style: "cancel" },
                                { text: "Delete", style: "destructive", onPress: () => void deleteAddress(address.addressId) },
                              ])
                            }
                            compact
                          />
                        </ButtonRow>
                      </View>
                    ))
                  ) : (
                    <Text style={typography.body}>No saved addresses yet.</Text>
                  )}
                  <ButtonRow>
                    <SecondaryButton
                      label={accountShowAddressForm ? "Hide form" : editingAddressId ? "Editing…" : "Add address"}
                      onPress={() => {
                        if (accountShowAddressForm) {
                          setAccountShowAddressForm(false);
                          setEditingAddressId(null);
                        } else {
                          startNewAddress(true);
                        }
                      }}
                    />
                  </ButtonRow>
                  {accountShowAddressForm ? (
                    <>
                      <PremiumInput value={addressLabel} onChangeText={setAddressLabel} placeholder="Label (Home, Work…)" />
                      <SecondaryButton
                        label={locatingDelivery ? "Getting location…" : deliveryLat != null ? "✓ Location captured — update" : "Use my location"}
                        onPress={() => void useMyLocationForDelivery()}
                        active={deliveryLat != null}
                        disabled={locatingDelivery}
                      />
                      <PremiumInput value={deliveryLine1} onChangeText={setDeliveryLine1} placeholder="Street address" />
                      <PremiumInput value={deliveryLine2} onChangeText={setDeliveryLine2} placeholder="Unit / apartment (optional)" />
                      <PremiumInput value={deliveryCity} onChangeText={setDeliveryCity} placeholder="City" />
                      <PremiumInput value={deliveryPostal} onChangeText={setDeliveryPostal} placeholder="Postcode" />
                      <PremiumInput
                        value={deliveryPhone}
                        onChangeText={setDeliveryPhone}
                        placeholder="Contact phone"
                        keyboardType="phone-pad"
                      />
                      <SecondaryButton
                        label={saveAddressAsDefault ? "★ Default address" : "Set as default"}
                        onPress={() => setSaveAddressAsDefault((v) => !v)}
                        active={saveAddressAsDefault}
                      />
                      <ButtonRow>
                        <PrimaryButton label="Save address" onPress={() => void saveCurrentAddress()} disabled={loading} />
                      </ButtonRow>
                    </>
                  ) : null}
                </Card>

                <Card>
                  <SectionTitle>Wallet & settings</SectionTitle>
                  <View style={{ gap: 4, padding: 12, borderRadius: 10, backgroundColor: colors.primaryDim, marginBottom: 8 }}>
                    <Text style={typography.label}>Wallet balance</Text>
                    <Text style={{ ...typography.label, fontSize: 22 }}>{formatAud(walletBalance)}</Text>
                    <Text style={typography.caption}>
                      Return credit stays here and can be applied on your next order.
                    </Text>
                  </View>
                  <ButtonRow>
                    <PrimaryButton
                      label="Enable order notifications"
                      onPress={() => void enableNotifications()}
                      disabled={loading}
                    />
                  </ButtonRow>
                  <ButtonRow>
                    <PrimaryButton label="Sign out" onPress={() => void logout()} disabled={loading} />
                    <SecondaryButton label="Delete account" onPress={confirmDeleteAccount} disabled={loading} />
                  </ButtonRow>
                  <Text style={{ ...typography.caption, marginTop: 8 }}>
                    Permanently deleting your account is required for App Store compliance.
                  </Text>
                </Card>
              </>
            ) : null}

            {screen === "home" ? (
              <>
                <CatalogSearchBar
                  mode={searchMode}
                  onModeChange={setSearchMode}
                  value={searchMode === "stores" ? storeSearch : search}
                  onChangeText={searchMode === "stores" ? setStoreSearch : setSearch}
                  onSubmit={submitCatalogSearch}
                  onScan={() => {
                    setSearchMode("products");
                    setScannerOpen(true);
                  }}
                />
                <PromoBannerCarousel banners={homeBanners} onPressBanner={onBannerPress} />
                <FeedHeader label="Catalog" title="All products" />
                {offerList}
              </>
            ) : null}

            {screen === "deals" ? (
              <>
                <FeedHeader label="Offers" title="Deals near you" description="Products on sale right now." />
                {offerList}
              </>
            ) : null}

            {screen === "storeCatalog" ? (
              <>
                <FeedHeader
                  label="Store"
                  title={storeCatalogStoreName || "Store"}
                  description={
                    storeCatalogLinkedOnly
                      ? "Products promoted on this banner."
                      : "In-stock products from this store."
                  }
                />
                {offerList}
              </>
            ) : null}

            {screen === "imperfectSale" ? (
              <>
                <FeedHeader
                  label="Clearance"
                  title="Imperfect sale picks"
                  description="Packaging dents, short-dated, or clearance lines — same quality, lower price."
                />
                {offerList}
              </>
            ) : null}

            {screen === "search" ? (
              <>
                <CatalogSearchBar
                  mode={searchMode}
                  onModeChange={setSearchMode}
                  value={searchMode === "stores" ? storeSearch : search}
                  onChangeText={searchMode === "stores" ? setStoreSearch : setSearch}
                  onSubmit={submitCatalogSearch}
                  onScan={() => {
                    setSearchMode("products");
                    setScannerOpen(true);
                  }}
                />
                {searchMode === "products" ? (
                  <>
                    {categories.length > 0 ? (
                      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                        {categories.map((cat) => (
                          <CategoryChip
                            key={cat.name}
                            label={cat.name}
                            count={cat.offerCount}
                            active={selectedCategory === cat.name}
                            onPress={() => void browseCategory(cat.name)}
                          />
                        ))}
                      </View>
                    ) : null}
                    {selectedCategory ? (
                      <SecondaryButton
                        label={`Clear “${selectedCategory}”`}
                        onPress={() => {
                          setSelectedCategory(null);
                          setSearchItems([]);
                          setNotice(null);
                        }}
                      />
                    ) : null}
                    {searchItems.length > 0 || loading || selectedCategory ? (
                      <>
                        <FeedHeader label="Results" title="Matching products" />
                        {offerList}
                      </>
                    ) : (
                      <EmptyState message="Search products by name, or tap Scan." />
                    )}
                  </>
                ) : (
                  <>
                    {(storeSearchResults.length > 0 ? storeSearchResults : nearbyStores).length === 0 ? (
                      <EmptyState message="Search stores by name or suburb." />
                    ) : (
                      (storeSearchResults.length > 0 ? storeSearchResults : nearbyStores).map((store) => (
                        <StoreCard
                          key={store.storeId}
                          name={store.name}
                          city={store.city}
                          address={store.addressLine1}
                          distanceKm={store.distanceKm}
                          openStatus={store.openStatus}
                          todayHours={store.todayHours}
                          onPress={() => void openStoreDetails(store.storeId)}
                        />
                      ))
                    )}
                  </>
                )}
              </>
            ) : null}

            {screen === "storeDetails" && selectedStore ? (
              <Card>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8, alignItems: "flex-start" }}>
                  <SectionTitle>{selectedStore.name}</SectionTitle>
                  <Text
                    style={[
                      typography.caption,
                      {
                        fontWeight: "700",
                        color:
                          selectedStore.openStatus === "Open"
                            ? "#15803D"
                            : selectedStore.openStatus === "Closed"
                              ? colors.error
                              : colors.muted,
                      },
                    ]}
                  >
                    {selectedStore.openStatus ?? "Unknown"}
                  </Text>
                </View>
                {selectedStore.description ? <Text style={typography.body}>{selectedStore.description}</Text> : null}
                <Text style={typography.body}>
                  {[selectedStore.addressLine1, selectedStore.city, selectedStore.postalCode].filter(Boolean).join(", ")
                    || "Address not listed"}
                </Text>
                {selectedStore.phoneNumber ? <Text style={typography.caption}>Phone: {selectedStore.phoneNumber}</Text> : null}
                {selectedStore.todayHours ? <Text style={typography.caption}>Today: {selectedStore.todayHours}</Text> : null}
                {selectedStore.distanceKm != null ? (
                  <Text style={typography.caption}>{selectedStore.distanceKm.toFixed(1)} km away</Text>
                ) : null}
                <Text style={typography.caption}>
                  Pickup {selectedStore.pickupEnabled ? "available" : "unavailable"}
                  {selectedStore.storeDeliveryEnabled
                    ? ` · Delivery within ${selectedStore.deliveryRadiusKm ?? "?"} km`
                    : " · Store delivery not offered"}
                </Text>
                <SectionTitle>Opening hours</SectionTitle>
                {(selectedStore.weeklyHours ?? []).length === 0 ? (
                  <EmptyState message="Hours not listed yet." />
                ) : (
                  selectedStore.weeklyHours!.map((day) => (
                    <Text key={day.day} style={typography.body}>
                      {day.day}: {day.hoursLabel}
                    </Text>
                  ))
                )}
                <ButtonRow>
                  <PrimaryButton
                    label="Browse deals"
                    onPress={() => {
                      setSearch(selectedStore.name);
                      setScreen("search");
                      void runSearch(1, false);
                    }}
                  />
                  <SecondaryButton label="Back" onPress={() => setScreen("search")} />
                </ButtonRow>
              </Card>
            ) : null}

            {screen === "product" && productDetails ? (
              <Card>
                <Text style={typography.label}>Product</Text>
                <View style={{ flexDirection: "row", gap: 12 }}>
                  <ProductImage uri={productDetails.imageUrl} size={88} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <SectionTitle>{productDetails.productName}</SectionTitle>
                    <Text style={typography.caption}>{productDetails.category}</Text>
                    <ProductCodeRow barcode={productDetails.barcode} sku={productDetails.sku} />
                  </View>
                </View>
                {productDetails.description ? <Text style={typography.body}>{productDetails.description}</Text> : null}
                {(() => {
                  const inStockOffers = productDetails.offers.filter((o) => o.availableQuantity > 0);
                  const outOfStock = inStockOffers.length === 0;
                  const productCartQty = selectedProductId
                    ? cartQtyByProduct.get(selectedProductId) ?? 0
                    : 0;
                  return (
                    <>
                      {outOfStock ? (
                        <View style={{ marginTop: 8, padding: 10, borderRadius: 10, backgroundColor: colors.errorDim }}>
                          <Text style={{ color: colors.error, fontWeight: "700" }}>Out of stock</Text>
                          <Text style={typography.body}>
                            This product isn’t available to add right now. Tap Notify me and we’ll alert you when it’s back.
                          </Text>
                        </View>
                      ) : bestOffer ? (
                        <Text style={{ color: bestOffer.discountPercent > 0 ? colors.deal : colors.primary, fontSize: 24, fontWeight: "700" }}>
                          {formatAud(bestOffer.discountPercent > 0 ? bestOffer.discountedPrice : bestOffer.originalPrice || productDetails.unitPrice)}{" "}
                          {bestOffer.discountPercent > 0 ? (
                          <Text style={{ fontSize: 14, color: colors.muted, textDecorationLine: "line-through" }}>
                            {formatAud(productDetails.unitPrice)}
                          </Text>
                          ) : null}
                        </Text>
                      ) : (
                        <Text style={{ color: colors.primary, fontSize: 24, fontWeight: "700" }}>{formatAud(productDetails.unitPrice)}</Text>
                      )}
                      {productDetails.nutritionSummary ? (
                        <View style={{ marginTop: 8 }}>
                          <Text style={typography.label}>Nutrition</Text>
                          <Text style={typography.body}>{productDetails.nutritionSummary}</Text>
                        </View>
                      ) : null}
                      {productDetails.offers.length > 0 ? (
                        <>
                          <Text style={typography.label}>Available at</Text>
                          {groupOffersByStore(productDetails.offers).map((store) => (
                            <Text key={store.storeId} style={typography.body}>
                              {store.storeName}: {formatAud(store.price)}
                              {store.discountPercent > 0 ? ` · ${store.discountPercent}% off` : ""}
                              {store.quantity > 0
                                ? ` · ${store.quantity} left${store.expiryLabel ? ` · ${store.expiryLabel}` : ""}`
                                : " · Out of stock"}
                            </Text>
                          ))}
                        </>
                      ) : null}
                      {selectedProductId ? (
                        <ButtonRow>
                          {outOfStock ? (
                            <PrimaryButton
                              label={
                                stockWatchProductIds.has(selectedProductId) ? "Watching — tap to stop" : "Notify me"
                              }
                              onPress={() =>
                                void (stockWatchProductIds.has(selectedProductId)
                                  ? unwatchStock(selectedProductId)
                                  : watchStock(selectedProductId))
                              }
                              disabled={loading}
                            />
                          ) : productCartQty > 0 ? null : (
                            <PrimaryButton
                              label="Add to cart"
                              onPress={() => void addToCart(selectedProductId, 1)}
                              disabled={loading}
                            />
                          )}
                        </ButtonRow>
                      ) : null}
                      {selectedProductId && !outOfStock && productCartQty > 0 ? (
                        <CartQtyControls
                          quantity={productCartQty}
                          maxQuantity={bestOffer?.availableQuantity}
                          onIncrease={() => {
                            if (productCartQty >= (bestOffer?.availableQuantity ?? productCartQty)) return;
                            void updateCartQuantity(selectedProductId, productCartQty + 1);
                          }}
                          onDecrease={() => void updateCartQuantity(selectedProductId, productCartQty - 1)}
                          onRemove={() => void removeFromCart(selectedProductId)}
                        />
                      ) : null}
                      <SecondaryButton
                        label="Enquire about this product"
                        onPress={() => void enquireAboutProduct()}
                        disabled={loading}
                      />
                    </>
                  );
                })()}
              </Card>
            ) : null}

            {screen === "shoppingList" ? (
              <Card>
                <Text style={typography.label}>Checkout</Text>
                <SectionTitle>{cart?.storeName ? `From ${cart.storeName}` : "Your order"}</SectionTitle>
                <Text style={typography.body}>One store per cart — pickup or delivery from that store only.</Text>
                {!cart || cart.items.length === 0 ? (
                  <EmptyState message="Your list is empty. Add deals from Home, Deals, or Search." />
                ) : (
                  cart.items.map((item) => (
                    <CartItemRow
                      key={item.productId}
                      name={item.productName}
                      barcode={item.barcode}
                      sku={item.sku}
                      unitPrice={item.unitPrice}
                      discountedUnitPrice={item.discountedUnitPrice}
                      quantity={item.quantity}
                      imageUrl={item.imageUrl}
                      onIncrease={() => void updateCartQuantity(item.productId, item.quantity + 1)}
                      onDecrease={() => void updateCartQuantity(item.productId, item.quantity - 1)}
                      onRemove={() => void removeFromCart(item.productId)}
                    />
                  ))
                )}

                {fulfillmentOptions.length > 0 ? (
                  <>
                    <Text style={typography.label}>How do you want it?</Text>
                    {fulfillmentOptions.map((option) => (
                      <SecondaryButton
                        key={option.type}
                        label={`${FULFILLMENT_LABELS[option.type] ?? "Option"}${option.deliveryFee ? ` · ${formatAud(option.deliveryFee)} fee` : option.deliveryFee === 0 && option.type !== 0 ? " · Free delivery" : ""}${option.available ? "" : " (unavailable)"}`}
                        onPress={() => {
                          if (!option.available) return;
                          setFulfillmentType(option.type);
                          setPaymentMethod(option.allowedPaymentMethods[0] ?? 0);
                        }}
                        active={fulfillmentType === option.type}
                      />
                    ))}
                    {fulfillmentOptions.find((o) => o.type === fulfillmentType && !o.available)?.blockReason ? (
                      <Text style={{ color: colors.deal, marginTop: 6 }}>{fulfillmentOptions.find((o) => o.type === fulfillmentType)?.blockReason}</Text>
                    ) : null}
                  </>
                ) : null}

                {fulfillmentType === 0 ? (
                  <>
                    <Text style={typography.label}>When will you collect?</Text>
                    <PremiumInput value={pickupDate} onChangeText={setPickupDate} placeholder="YYYY-MM-DD" />
                    <PremiumInput value={pickupTime} onChangeText={setPickupTime} placeholder="HH:MM (24h)" />
                    <Text style={typography.body}>Pay in store when you collect — no online payment for pickup.</Text>
                  </>
                ) : (
                  <>
                    <Text style={typography.label}>Delivery address</Text>
                    {savedAddresses.length > 0 ? (
                      <>
                        <Text style={typography.body}>Saved addresses</Text>
                        {savedAddresses.map((address) => (
                          <View key={address.addressId} style={{ gap: 6, marginBottom: 8 }}>
                            <SecondaryButton
                              label={`${address.isDefault ? "★ " : ""}${address.label} — ${address.line1}, ${address.city}`}
                              onPress={() => applyAddressToForm(address)}
                              active={selectedAddressId === address.addressId}
                            />
                            <ButtonRow>
                              <SecondaryButton label="Edit" onPress={() => startEditAddress(address)} compact />
                              <SecondaryButton
                                label="Delete"
                                onPress={() =>
                                  Alert.alert("Delete address?", "This cannot be undone.", [
                                    { text: "Cancel", style: "cancel" },
                                    { text: "Delete", style: "destructive", onPress: () => void deleteAddress(address.addressId) },
                                  ])
                                }
                                compact
                              />
                            </ButtonRow>
                          </View>
                        ))}
                      </>
                    ) : (
                      <Text style={typography.body}>No saved addresses yet — add one below or use GPS.</Text>
                    )}
                    <ButtonRow>
                      <SecondaryButton
                        label={showAddressForm ? "Hide form" : editingAddressId ? "Editing…" : "Add address"}
                        onPress={() => {
                          if (showAddressForm) {
                            setShowAddressForm(false);
                            setEditingAddressId(null);
                          } else {
                            startNewAddress();
                          }
                        }}
                      />
                    </ButtonRow>
                    {(showAddressForm || savedAddresses.length === 0 || !selectedAddressId) ? (
                      <>
                        <PremiumInput value={addressLabel} onChangeText={setAddressLabel} placeholder="Label (Home, Work…)" />
                        <SecondaryButton
                          label={locatingDelivery ? "Getting location…" : deliveryLat != null ? "✓ Location captured — update" : "Use my location"}
                          onPress={() => void useMyLocationForDelivery()}
                          active={deliveryLat != null}
                          disabled={locatingDelivery}
                        />
                        {deliveryLat != null ? (
                          <Text style={{ ...typography.body, fontSize: 13, color: colors.muted }}>
                            GPS: {deliveryLat.toFixed(5)}, {deliveryLng!.toFixed(5)}
                          </Text>
                        ) : (
                          <Text style={typography.body}>We need your precise location to check the store&apos;s delivery radius.</Text>
                        )}
                        <PremiumInput value={deliveryLine1} onChangeText={setDeliveryLine1} placeholder="Street address" />
                        <PremiumInput value={deliveryLine2} onChangeText={setDeliveryLine2} placeholder="Apt / unit (optional)" />
                        <PremiumInput value={deliveryCity} onChangeText={setDeliveryCity} placeholder="City" />
                        <PremiumInput value={deliveryPostal} onChangeText={setDeliveryPostal} placeholder="Postcode" />
                        <PremiumInput
                          value={deliveryPhone}
                          onChangeText={setDeliveryPhone}
                          placeholder="Phone (04XX XXX XXX)"
                          keyboardType="phone-pad"
                        />
                        <SecondaryButton
                          label={saveAddressAsDefault ? "★ Default address" : "Set as default"}
                          onPress={() => setSaveAddressAsDefault((v) => !v)}
                          active={saveAddressAsDefault}
                        />
                        <PrimaryButton
                          label={editingAddressId ? "Update address" : "Save address"}
                          onPress={() => void saveCurrentAddress()}
                          disabled={loading}
                        />
                      </>
                    ) : (
                      <>
                        <Text style={{ ...typography.body, color: colors.muted }}>
                          {[deliveryLine1, deliveryLine2, deliveryCity, deliveryPostal].filter(Boolean).join(", ")}
                          {deliveryPhone ? ` · ${deliveryPhone}` : ""}
                        </Text>
                        {deliveryLat == null ? (
                          <SecondaryButton
                            label={locatingDelivery ? "Getting location…" : "Use my location (required)"}
                            onPress={() => void useMyLocationForDelivery()}
                            disabled={locatingDelivery}
                          />
                        ) : (
                          <Text style={{ ...typography.body, fontSize: 13, color: colors.muted }}>
                            GPS: {deliveryLat.toFixed(5)}, {deliveryLng!.toFixed(5)}
                          </Text>
                        )}
                      </>
                    )}
                    <Text style={typography.label}>Payment</Text>
                    {(fulfillmentOptions.find((o) => o.type === fulfillmentType)?.allowedPaymentMethods ?? []).map((pm) => (
                      <SecondaryButton
                        key={pm}
                        label={PAYMENT_LABELS[pm] ?? "Payment"}
                        onPress={() => setPaymentMethod(pm)}
                        active={paymentMethod === pm}
                      />
                    ))}
                    {fulfillmentType === 2 ? (
                      <Text style={typography.body}>
                        Courier delivery — the store will arrange drop-off. Partner booking is coming soon; you can still place the order now.
                      </Text>
                    ) : null}
                    {fulfillmentType === 1 ? (
                      <Text style={typography.body}>Store delivery — the supermarket delivers to your address.</Text>
                    ) : null}
                    {walletBalance > 0 ? (
                      <>
                        <Text style={typography.label}>Wallet</Text>
                        <Text style={typography.body}>
                          Available credit: {formatAud(walletBalance)}. Apply it to reduce what you pay now.
                        </Text>
                        <SecondaryButton
                          label={useWalletCredit ? `Using wallet (${formatAud(walletBalance)})` : "Don't use wallet"}
                          onPress={() => setUseWalletCredit((v) => !v)}
                          active={useWalletCredit}
                        />
                      </>
                    ) : null}
                  </>
                )}

                <PremiumInput value={pickupNotes} onChangeText={setPickupNotes} placeholder="Optional note for the store" multiline />
                {cart && cart.items.length > 0 ? (
                  <CartSummary
                    subtotal={cart.subtotal}
                    deliveryFee={
                      fulfillmentOptions.find((o) => o.type === fulfillmentType && o.available)?.deliveryFee
                      ?? fulfillmentOptions.find((o) => o.type === fulfillmentType)?.deliveryFee
                      ?? 0
                    }
                    fulfillmentLabel={FULFILLMENT_LABELS[fulfillmentType] ?? "Fulfillment"}
                    paymentLabel={PAYMENT_LABELS[paymentMethod] ?? undefined}
                    addressSummary={
                      fulfillmentType === 0
                        ? undefined
                        : [deliveryLine1, deliveryCity, deliveryPostal].filter(Boolean).join(", ") || undefined
                    }
                    itemCount={cart.items.reduce((sum, item) => sum + item.quantity, 0)}
                  />
                ) : null}
                <ButtonRow>
                  <PrimaryButton
                    label="Place order"
                    onPress={() => void placeOrder()}
                    disabled={loading || !cart?.items.length || !fulfillmentOptions.some((o) => o.type === fulfillmentType && o.available)}
                  />
                </ButtonRow>
              </Card>
            ) : null}

            {screen === "enquiries" ? (
              <Card>
                <Text style={typography.label}>Ask</Text>
                <SectionTitle>
                  {enquiryProduct ? `Ask about ${enquiryProduct.productName}` : "Message a store"}
                </SectionTitle>
                {enquiryProduct ? (
                  <Text style={typography.body}>
                    Product details will be sent automatically. Type only your question.
                  </Text>
                ) : (
                  <Text style={typography.body}>
                    Ask about stock, hours, or your order. The supermarket replies in their owner dashboard — you’ll get a notification.
                  </Text>
                )}
                {enquiryProduct ? (
                  <View style={{ gap: 4, padding: 12, borderRadius: 10, backgroundColor: colors.primaryDim }}>
                    <Text style={{ color: colors.text, fontWeight: "700" }}>{enquiryProduct.productName}</Text>
                    <Text style={typography.caption}>
                      {[enquiryProduct.storeName, enquiryProduct.category, enquiryProduct.barcode, enquiryProduct.sku]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                  </View>
                ) : null}
                {!enquiryProduct || !enquiryProduct.storeId ? (
                  <>
                    <Text style={typography.label}>Store</Text>
                    {enquiryStores.length === 0 ? (
                      <EmptyState message="No stores loaded." />
                    ) : (
                      enquiryStores.slice(0, 12).map((store) => (
                        <SecondaryButton
                          key={store.storeId}
                          label={store.name}
                          onPress={() => setEnquiryStoreId(store.storeId)}
                          active={enquiryStoreId === store.storeId}
                        />
                      ))
                    )}
                  </>
                ) : (
                  <Text style={typography.caption}>To {enquiryProduct.storeName ?? "the store"}</Text>
                )}
                {!enquiryProduct ? (
                  <PremiumInput value={enquirySubject} onChangeText={setEnquirySubject} placeholder="Subject" />
                ) : null}
                <PremiumInput
                  value={enquiryMessage}
                  onChangeText={setEnquiryMessage}
                  placeholder={enquiryProduct ? "Your question about this product…" : "Your question…"}
                  multiline
                />
                <PrimaryButton label="Send enquiry" onPress={() => void submitEnquiry()} disabled={loading} />

                <Text style={{ ...typography.label, marginTop: 16 }}>Your enquiries</Text>
                {myEnquiries.length === 0 ? (
                  <EmptyState message="No enquiries yet." />
                ) : (
                  myEnquiries.map((item) => (
                    <View key={item.enquiryId} style={{ gap: 6, marginBottom: 14 }}>
                      <Text style={typography.body}>
                        {item.subject} · {item.storeName}
                      </Text>
                      <Text style={typography.caption}>
                        {item.status} · {formatVisitWhen(item.createdAtUtc)}
                      </Text>
                      <Text style={typography.body}>{item.message}</Text>
                      {item.ownerReply ? (
                        <Text style={{ ...typography.body, color: colors.primary }}>
                          Store reply: {item.ownerReply}
                        </Text>
                      ) : null}
                    </View>
                  ))
                )}
              </Card>
            ) : null}

            {screen === "scheduleConfirm" && lastOrder ? (
              <Card>
                <Text style={typography.label}>Confirmed</Text>
                <SectionTitle>{lastOrder.fulfillmentType !== 0 ? "Order placed" : "Visit confirmed"}</SectionTitle>
                <Text style={typography.body}>
                  {lastOrder.paymentRequired
                    ? lastOrder.paymentStatus === 2
                      ? "Payment received. The store will prepare your order."
                      : "Pay online now to confirm your order."
                    : lastOrder.fulfillmentType !== 0
                      ? "The store has been notified and will prepare your delivery."
                      : "The store has been notified. Pay and collect your items when you arrive."}
                </Text>
                <Text style={typography.body}>
                  Status: {lastOrder.statusLabel} · {FULFILLMENT_LABELS[lastOrder.fulfillmentType] ?? "Order"} ·{" "}
                  {PAYMENT_LABELS[lastOrder.paymentMethod] ?? "Payment"} · {formatAud(lastOrder.totalAmount)}
                  {lastOrder.deliveryFee > 0 || lastOrder.platformFeeAmount > 0
                    ? ` (incl.${lastOrder.deliveryFee > 0 ? ` ${formatAud(lastOrder.deliveryFee)} delivery` : ""}${lastOrder.platformFeeAmount > 0 ? ` ${formatAud(lastOrder.platformFeeAmount)} service fee` : ""})`
                    : ""}
                </Text>
                {lastOrder.paymentRequired ? (
                  <Text style={typography.body}>
                    Payment status: {PAYMENT_STATUS_LABELS[lastOrder.paymentStatus] ?? "Pending"}
                  </Text>
                ) : null}
                <VisitCard
                  storeName={lastOrder.storeName}
                  when={formatVisitWhen(lastOrder.plannedPickupAtUtc ?? lastOrder.deliveryEtaUtc ?? lastOrder.placedAtUtc)}
                  status={lastOrder.statusLabel}
                  items={lastOrder.items}
                  onPress={() => void openOrderDetails(lastOrder.orderId)}
                />
                <ButtonRow>
                  {lastOrder.paymentRequired && lastOrder.paymentStatus !== 2 ? (
                    <PrimaryButton
                      label={loading ? "Opening payment…" : "Pay now"}
                      onPress={() => void payForOrder(lastOrder.orderId)}
                      disabled={loading}
                    />
                  ) : null}
                  {lastOrder.canCancel ? (
                    <SecondaryButton
                      label="Cancel order"
                      onPress={() =>
                        Alert.alert("Cancel order?", "The store will be notified.", [
                          { text: "Keep order", style: "cancel" },
                          { text: "Cancel order", style: "destructive", onPress: () => void cancelOrder(lastOrder.orderId) },
                        ])
                      }
                    />
                  ) : null}
                  <PrimaryButton label="Order details" onPress={() => void openOrderDetails(lastOrder.orderId)} />
                  <SecondaryButton label="Browse deals" onPress={() => setScreen("deals")} />
                </ButtonRow>
              </Card>
            ) : null}

            {screen === "orderDetails" && lastOrder ? (
              <Card>
                <Text style={typography.label}>Live status</Text>
                <SectionTitle>{lastOrder.storeName}</SectionTitle>
                <Text style={{ ...typography.label, fontSize: 18, marginVertical: 6 }}>{lastOrder.statusLabel}</Text>
                <Text style={typography.body}>
                  {FULFILLMENT_LABELS[lastOrder.fulfillmentType] ?? "Order"} · {PAYMENT_LABELS[lastOrder.paymentMethod] ?? "Payment"}
                </Text>
                <Text style={typography.body}>
                  Placed {formatVisitWhen(lastOrder.placedAtUtc)}
                  {lastOrder.plannedPickupAtUtc ? ` · Pickup ${formatVisitWhen(lastOrder.plannedPickupAtUtc)}` : ""}
                  {lastOrder.deliveryEtaUtc ? ` · ETA ${formatVisitWhen(lastOrder.deliveryEtaUtc)}` : ""}
                </Text>
                {lastOrder.deliveryAddress ? (
                  <Text style={typography.body}>
                    Deliver to {[lastOrder.deliveryAddress.line1, lastOrder.deliveryAddress.city, lastOrder.deliveryAddress.postalCode]
                      .filter(Boolean)
                      .join(", ")}
                    {lastOrder.deliveryAddress.phone ? ` · ${lastOrder.deliveryAddress.phone}` : ""}
                  </Text>
                ) : null}
                {lastOrder.customerNotes ? <Text style={typography.body}>Note: {lastOrder.customerNotes}</Text> : null}
                <Text style={typography.label}>Items</Text>
                {lastOrder.items.map((item) => (
                  <Text key={`${item.productId}-${item.productName}`} style={typography.body}>
                    • {item.productName} × {item.quantity}
                    {item.discountedUnitPrice > 0 || item.unitPrice > 0
                      ? ` · ${formatAud((item.discountedUnitPrice || item.unitPrice) * item.quantity)}`
                      : ""}
                  </Text>
                ))}
                <CartSummary
                  subtotal={
                    lastOrder.subtotalAmount
                      ? Math.max(0, lastOrder.subtotalAmount - lastOrder.discountAmount)
                      : Math.max(0, lastOrder.totalAmount - lastOrder.deliveryFee - lastOrder.platformFeeAmount)
                  }
                  deliveryFee={lastOrder.deliveryFee}
                  platformFee={lastOrder.platformFeeAmount}
                  fulfillmentLabel={FULFILLMENT_LABELS[lastOrder.fulfillmentType]}
                  paymentLabel={PAYMENT_LABELS[lastOrder.paymentMethod]}
                  addressSummary={
                    lastOrder.deliveryAddress
                      ? [lastOrder.deliveryAddress.line1, lastOrder.deliveryAddress.city].filter(Boolean).join(", ")
                      : undefined
                  }
                  itemCount={lastOrder.items.reduce((sum, item) => sum + item.quantity, 0)}
                />
                {lastOrder.walletAmountApplied > 0 ? (
                  <Text style={typography.body}>Wallet used: {formatAud(lastOrder.walletAmountApplied)}</Text>
                ) : null}
                {lastOrder.refundedToWallet ? (
                  <Text style={typography.body}>Refund credited to your wallet.</Text>
                ) : null}
                {lastOrder.paymentRequired ? (
                  <Text style={typography.body}>
                    {PAYMENT_STATUS_LABELS[lastOrder.paymentStatus] ?? "Payment pending"} · Updates refresh automatically
                  </Text>
                ) : (
                  <Text style={typography.body}>Status updates refresh automatically while this screen is open.</Text>
                )}
                <ButtonRow>
                  {lastOrder.paymentRequired && lastOrder.paymentStatus !== 2 && lastOrder.statusLabel !== "Cancelled" ? (
                    <PrimaryButton label="Pay now" onPress={() => void payForOrder(lastOrder.orderId)} disabled={loading} />
                  ) : null}
                  {lastOrder.canCancel ? (
                    <SecondaryButton
                      label="Cancel order"
                      onPress={() =>
                        Alert.alert("Cancel order?", "The store will be notified.", [
                          { text: "Keep order", style: "cancel" },
                          { text: "Cancel order", style: "destructive", onPress: () => void cancelOrder(lastOrder.orderId) },
                        ])
                      }
                    />
                  ) : null}
                  {lastOrder.canRequestReturn ? (
                    <PrimaryButton
                      label="Return order"
                      onPress={() =>
                        Alert.alert(
                          "Return this order?",
                          "Choose how you want your refund. Wallet credit can be used on your next order.",
                          [
                            { text: "Keep order", style: "cancel" },
                            {
                              text: "Refund to wallet",
                              onPress: () => void requestReturn(lastOrder.orderId, true),
                            },
                            {
                              text: "Refund to bank/card",
                              onPress: () => void requestReturn(lastOrder.orderId, false),
                            },
                          ]
                        )
                      }
                      disabled={loading}
                    />
                  ) : null}
                  <SecondaryButton label="All orders" onPress={() => void loadMyOrders()} />
                </ButtonRow>
              </Card>
            ) : null}

            {screen === "pickupVisits" ? (
              <Card>
                <Text style={typography.label}>History</Text>
                <SectionTitle>My orders</SectionTitle>
                <Text style={typography.body}>Tap an order for live details. Status refreshes every few seconds.</Text>
                {myOrders.length === 0 ? (
                  <EmptyState message="No orders yet." />
                ) : (
                  myOrders.map((order) => (
                    <View key={order.orderId} style={{ gap: 10, marginBottom: 12 }}>
                      <VisitCard
                        storeName={`${order.storeName} · ${FULFILLMENT_LABELS[order.fulfillmentType] ?? "Order"}`}
                        when={formatVisitWhen(order.plannedPickupAtUtc ?? order.deliveryEtaUtc ?? order.placedAtUtc)}
                        status={order.statusLabel}
                        items={order.items}
                        onPress={() => void openOrderDetails(order.orderId)}
                      />
                      <Text style={typography.body}>
                        {formatAud(order.totalAmount)}
                        {order.paymentRequired
                          ? ` · ${PAYMENT_STATUS_LABELS[order.paymentStatus] ?? "Payment pending"}`
                          : ""}
                      </Text>
                      <ButtonRow>
                        <SecondaryButton label="Details" onPress={() => void openOrderDetails(order.orderId)} compact />
                        {order.paymentRequired && order.paymentStatus !== 2 && order.statusLabel !== "Cancelled" ? (
                          <PrimaryButton label="Pay now" onPress={() => void payForOrder(order.orderId)} disabled={loading} />
                        ) : null}
                        {order.canCancel ? (
                          <SecondaryButton
                            label="Cancel"
                            compact
                            onPress={() =>
                              Alert.alert("Cancel order?", "The store will be notified.", [
                                { text: "Keep", style: "cancel" },
                                { text: "Cancel", style: "destructive", onPress: () => void cancelOrder(order.orderId) },
                              ])
                            }
                          />
                        ) : null}
                      </ButtonRow>
                    </View>
                  ))
                )}
              </Card>
            ) : null}
          </ScreenBody>
        )}

        {!showAuth ? <HelpSupport /> : null}
      </ScrollView>

      {showBottomNav ? (
        <BottomNav
          active={bottomNavTab(screen)}
          onHome={() => {
            setStoreCatalogStoreId("");
            setStoreCatalogProductIds([]);
            setScreen("home");
          }}
          onDeals={() => setScreen("deals")}
          onList={() => void openCart()}
          onOrders={() => void loadMyOrders()}
        />
      ) : null}
    </SafeAreaView>
  );
}
