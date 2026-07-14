import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Linking from "expo-linking";
import * as Location from "expo-location";
import * as WebBrowser from "expo-web-browser";
import React, { useEffect, useMemo, useState } from "react";
import { SafeAreaView, ScrollView, Text, View } from "react-native";
import { BarcodeScannerModal } from "./components/BarcodeScannerModal";
import { AppTopBar, AuthHero, FeedHeader, QuickActionGrid, ScreenBody } from "./components/layout";
import {
  AiResponseCard,
  AmbientBackground,
  BottomNav,
  ButtonRow,
  Card,
  CartItemRow,
  EmptyState,
  HelpSupport,
  LoadMoreButton,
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
  WishlistItemRow,
  LoadingSpinner,
} from "./components/ui";
import { formatAud } from "./lib/currency";
import {
  formatVisitWhen,
  normalizeCartItem,
  normalizeOffer,
  normalizeOrder,
  normalizeFulfillmentOption,
  normalizeStore,
  normalizeWishlistItem,
  FULFILLMENT_LABELS,
  PAYMENT_LABELS,
  PAYMENT_STATUS_LABELS,
  type FulfillmentOption,
  type NormalizedOrder,
  num,
  pick,
  str,
  type NormalizedOffer,
  type NormalizedStore,
  type NormalizedWishlistItem,
} from "./lib/normalize";
import { colors, shared, typography } from "./theme";
import { createOrderCheckout, refreshOrder } from "./lib/stripeCheckout";

const API = process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://localhost:5080";
const PAGE_SIZE = 20;

type Screen =
  | "login"
  | "register"
  | "forgot"
  | "home"
  | "imperfectSale"
  | "search"
  | "product"
  | "ai"
  | "shoppingList"
  | "wishlist"
  | "pickupVisits"
  | "scheduleConfirm";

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
};

type AiState = {
  reply: string;
  nutritionNote?: string;
  offers: NormalizedOffer[];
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

const NAV_SCREENS: Screen[] = ["home", "imperfectSale", "search", "ai", "shoppingList", "wishlist"];

function authTitle(screen: Screen): string {
  if (screen === "login") return "Sign in";
  if (screen === "register") return "Create account";
  return "Reset password";
}

function screenTitle(screen: Screen): string {
  switch (screen) {
    case "home":
      return "Today's deals";
    case "imperfectSale":
      return "Imperfect sale";
    case "search":
      return "Search";
    case "ai":
      return "AI shopping guide";
    case "shoppingList":
      return "Checkout";
    case "wishlist":
      return "Saved items";
    case "product":
      return "Product";
    case "pickupVisits":
      return "My orders";
    case "scheduleConfirm":
      return "Visit scheduled";
    default:
      return "NoWasteMart";
  }
}

function screenSubtitle(screen: Screen): string | undefined {
  switch (screen) {
    case "home":
      return "Near-expiry savings from local stores";
    case "imperfectSale":
      return "Clearance and marked-down stock";
    case "search":
      return "Search by name, category, or barcode";
    case "ai":
      return "Diet tips and deal ideas";
    case "shoppingList":
      return "Pickup or delivery from one store";
    case "wishlist":
      return "Products you want to buy later";
    default:
      return undefined;
  }
}

function bottomNavTab(screen: Screen): "home" | "search" | "list" | "wishlist" {
  if (screen === "search") return "search";
  if (screen === "shoppingList") return "list";
  if (screen === "wishlist") return "wishlist";
  return "home";
}

function canGoBack(screen: Screen): boolean {
  return screen === "product" || screen === "pickupVisits" || screen === "scheduleConfirm"
    || screen === "imperfectSale" || screen === "ai";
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

export default function App() {
  const [booting, setBooting] = useState(true);
  const [screen, setScreen] = useState<Screen>("login");
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [query, setQuery] = useState("high protein low sugar snacks");
  const [search, setSearch] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);

  const [homeItems, setHomeItems] = useState<NormalizedOffer[]>([]);
  const [homePage, setHomePage] = useState(1);
  const [homeHasMore, setHomeHasMore] = useState(false);

  const [imperfectSaleItems, setImperfectSaleItems] = useState<NormalizedOffer[]>([]);
  const [imperfectPage, setImperfectPage] = useState(1);
  const [imperfectHasMore, setImperfectHasMore] = useState(false);

  const [searchItems, setSearchItems] = useState<NormalizedOffer[]>([]);
  const [searchPage, setSearchPage] = useState(1);
  const [searchHasMore, setSearchHasMore] = useState(false);

  const [nearbyStores, setNearbyStores] = useState<NormalizedStore[]>([]);

  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [productDetails, setProductDetails] = useState<ProductDetailsState | null>(null);

  const [aiResponse, setAiResponse] = useState<AiState | null>(null);
  const [cartStoreId, setCartStoreId] = useState("");
  const [cart, setCart] = useState<CartState | null>(null);
  const [wishlistItems, setWishlistItems] = useState<NormalizedWishlistItem[]>([]);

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
  const [fulfillmentOptions, setFulfillmentOptions] = useState<FulfillmentOption[]>([]);
  const [deliveryLine1, setDeliveryLine1] = useState("");
  const [deliveryCity, setDeliveryCity] = useState("");
  const [deliveryPostal, setDeliveryPostal] = useState("");
  const [deliveryPhone, setDeliveryPhone] = useState("");
  const [deliveryLat, setDeliveryLat] = useState<number | null>(null);
  const [deliveryLng, setDeliveryLng] = useState<number | null>(null);
  const [locatingDelivery, setLocatingDelivery] = useState(false);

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
  }, [accessToken]);

  useEffect(() => {
    if (!accessToken) return;

    async function handlePaymentReturn(url: string) {
      if (!url.includes("payment/")) return;
      try {
        const parsed = Linking.parse(url);
        const orderId = typeof parsed.queryParams?.orderId === "string" ? parsed.queryParams.orderId : null;
        if (!orderId) return;
        await syncOrderPaymentStatus(orderId);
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
    if (screen === "home") void loadHome(1, false);
    if (screen === "imperfectSale") void loadImperfectSale(1, false);
  }, [screen, accessToken]);

  const cartProductIds = useMemo(
    () => new Set((cart?.items ?? []).map((item) => item.productId)),
    [cart]
  );

  const wishlistProductIds = useMemo(
    () => new Set(wishlistItems.map((item) => item.productId)),
    [wishlistItems]
  );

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
  }

  async function authedFetch(path: string, init: RequestInit = {}, retry = true): Promise<Response> {
    const headers: Record<string, string> = {
      ...(init.headers as Record<string, string>),
      "Content-Type": "application/json",
    };
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    const res = await fetch(`${API}${path}`, { ...init, headers });
    if (res.status !== 401 || !retry || !refreshToken) return res;

    const refreshRes = await fetch(`${API}/api/auth/refresh`, {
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
    const next: CartState = {
      cartId: str(body, "cartId", "CartId"),
      storeId: str(body, "storeId", "StoreId"),
      storeName: str(body, "storeName", "StoreName"),
      items: itemsRaw.map(normalizeCartItem),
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
      const wishRes = await authedFetch(`/api/customer/wishlist`, { method: "GET" });
      if (wishRes.ok) {
        const body = await wishRes.json().catch(() => ({}));
        const itemsRaw = pick<unknown[]>(body, "items", "Items") ?? [];
        setWishlistItems(itemsRaw.map(normalizeWishlistItem));
      }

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

  async function login() {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`${API}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.message ?? `Login failed (${res.status})`);
        return;
      }
      await saveTokens(body);
      setScreen("home");
      setNotice("Welcome back.");
      void refreshSavedState();
    } finally {
      setLoading(false);
    }
  }

  async function register() {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`${API}/api/auth/register/request-invite`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, role: "Customer" }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.message ?? `Request failed (${res.status})`);
        return;
      }
      setNotice(
        "If this email can be registered, we sent a sign-up link. Finish creating your account, then sign in here."
      );
      setScreen("login");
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
    await clearTokens();
    setScreen("login");
    setNotice(null);
    setError(null);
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
      if (!append) setNotice(`${parsed.total || parsed.items.length} deal${parsed.total === 1 ? "" : "s"} near you`);
    } finally {
      setLoading(false);
    }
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

  async function runSearch(page = 1, append = false, term = search) {
    if (!term.trim()) {
      setError("Enter a product name, category, or EAN barcode.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const q = encodeURIComponent(term.trim());
      const res = await authedFetch(`/api/customer/search?q=${q}&page=${page}&pageSize=${PAGE_SIZE}`, { method: "GET" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(`Search failed (${res.status})`);
        return;
      }
      const parsed = parsePagedOffers(body, append ? searchItems : []);
      setSearchItems(parsed.items);
      setSearchPage(parsed.page || page);
      setSearchHasMore(parsed.hasNext);
      if (!append) setNotice(`Found ${parsed.total || parsed.items.length} offer${parsed.total === 1 ? "" : "s"}`);
    } finally {
      setLoading(false);
    }
  }

  async function loadNearbyStores() {
    setLoading(true);
    setError(null);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setError("Location permission is needed to find nearby stores.");
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { latitude, longitude } = position.coords;
      const res = await authedFetch(
        `/api/customer/nearby-stores?latitude=${latitude}&longitude=${longitude}&radiusKm=25`,
        { method: "GET" }
      );
      const body = await res.json().catch(() => []);
      if (!res.ok) {
        setError(`Could not load stores (${res.status})`);
        return;
      }
      const stores = (Array.isArray(body) ? body : []).map(normalizeStore);
      setNearbyStores(stores);
      setNotice(stores.length ? `${stores.length} store${stores.length === 1 ? "" : "s"} nearby` : "No stores with location data nearby.");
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
        setError(`Product load failed (${res.status})`);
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
      setScreen("product");
    } finally {
      setLoading(false);
    }
  }

  async function askAi() {
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(`/api/customer/ai-chat`, {
        method: "POST",
        body: JSON.stringify({ message: query }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(`AI chat failed (${res.status})`);
        return;
      }
      const offersRaw = pick<unknown[]>(body, "suggestedOffers", "SuggestedOffers") ?? [];
      setAiResponse({
        reply: str(body, "reply", "Reply"),
        nutritionNote: str(body, "nutritionNote", "NutritionNote") || undefined,
        offers: offersRaw.map(normalizeOffer),
      });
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
        setError(body?.message ?? body?.title ?? `Add to cart failed (${res.status})`);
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
      setScreen("shoppingList");
    } finally {
      setLoading(false);
    }
  }

  async function addToWishlist(productId: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(`/api/customer/wishlist/items`, {
        method: "POST",
        body: JSON.stringify({ productId }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 403) {
          setError("Wishlist requires a customer account. Register or sign in as a customer (not store owner).");
          return;
        }
        setError(body?.message ?? `Add to wishlist failed (${res.status})`);
        return;
      }
      const itemsRaw = pick<unknown[]>(body, "items", "Items") ?? [];
      setWishlistItems(itemsRaw.map(normalizeWishlistItem));
      setNotice("Saved to wishlist");
    } finally {
      setLoading(false);
    }
  }

  async function removeFromWishlist(productId: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(`/api/customer/wishlist/items/${productId}`, { method: "DELETE" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.message ?? `Remove failed (${res.status})`);
        return;
      }
      const itemsRaw = pick<unknown[]>(body, "items", "Items") ?? [];
      setWishlistItems(itemsRaw.map(normalizeWishlistItem));
    } finally {
      setLoading(false);
    }
  }

  async function openWishlist() {
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(`/api/customer/wishlist`, { method: "GET" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(`Wishlist load failed (${res.status})`);
        return;
      }
      const itemsRaw = pick<unknown[]>(body, "items", "Items") ?? [];
      setWishlistItems(itemsRaw.map(normalizeWishlistItem));
      setScreen("wishlist");
    } finally {
      setLoading(false);
    }
  }

  async function loadFulfillmentOptions(storeId: string) {
    const res = await authedFetch(`/api/customer/fulfillment-options?storeId=${storeId}`, { method: "GET" });
    if (!res.ok) return;
    const body = await res.json().catch(() => ({}));
    const optionsRaw = pick<unknown[]>(body, "options", "Options") ?? [];
    const options = optionsRaw.map(normalizeFulfillmentOption);
    setFulfillmentOptions(options);
    const firstAvailable = options.find((o) => o.available);
    if (firstAvailable) {
      setFulfillmentType(firstAvailable.type);
      setPaymentMethod(firstAvailable.allowedPaymentMethods[0] ?? 0);
    }
  }

  async function useMyLocationForDelivery() {
    setLocatingDelivery(true);
    setError(null);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setError("Location permission is needed to confirm delivery to your address.");
        return;
      }

      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const { latitude, longitude } = position.coords;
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
        // Coordinates are still valid even if reverse geocoding fails.
      }

      setNotice("Location captured — check your address looks correct.");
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
                  line2: null,
                  city: deliveryCity.trim(),
                  postalCode: deliveryPostal.trim(),
                  phone: deliveryPhone.trim() || null,
                  latitude: deliveryLat,
                  longitude: deliveryLng,
                },
          customerNotes: pickupNotes.trim() || null,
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

  async function syncOrderPaymentStatus(orderId: string) {
    const refreshed = await refreshOrder(authedFetch, orderId);
    const normalized = normalizeOrder(refreshed);
    setLastOrder((current) => (current?.orderId === orderId ? normalized : current));
    setMyOrders((prev) => prev.map((order) => (order.orderId === orderId ? normalized : order)));
    if (normalized.paymentStatus === 2) {
      setNotice("Payment received. The store will prepare your order.");
      setError(null);
    } else if (normalized.paymentStatus === 3) {
      setError("Payment failed. You can try again.");
    }
    return normalized;
  }

  async function payForOrder(orderId: string) {
    setLoading(true);
    setError(null);
    try {
      const successUrl = Linking.createURL("payment/success", { queryParams: { orderId } });
      const cancelUrl = Linking.createURL("payment/cancel", { queryParams: { orderId } });
      const checkout = await createOrderCheckout(authedFetch, orderId, successUrl, cancelUrl);
      const result = await WebBrowser.openAuthSessionAsync(checkout.checkoutUrl, successUrl);
      if (result.type === "success" || result.type === "dismiss" || result.type === "cancel") {
        await syncOrderPaymentStatus(orderId);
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
        setError(`Could not load orders (${res.status})`);
        return;
      }
      setMyOrders((Array.isArray(body) ? body : []).map(normalizeOrder));
      setScreen("pickupVisits");
    } finally {
      setLoading(false);
    }
  }

  async function loadPickupVisits() {
    await loadMyOrders();
  }

  function onBarcodeScanned(value: string) {
    setSearch(value.replace(/\D/g, ""));
    setScreen("search");
    void runSearch(1, false, value.replace(/\D/g, ""));
  }

  const currentList = useMemo(() => {
    if (screen === "home") return homeItems;
    if (screen === "imperfectSale") return imperfectSaleItems;
    if (screen === "search") return searchItems;
    return [];
  }, [screen, homeItems, imperfectSaleItems, searchItems]);

  const listHasMore = screen === "home" ? homeHasMore : screen === "imperfectSale" ? imperfectHasMore : searchHasMore;
  const listPage = screen === "home" ? homePage : screen === "imperfectSale" ? imperfectPage : searchPage;

  function goBack() {
    if (screen === "product") setScreen("home");
    else if (screen === "pickupVisits") setScreen("shoppingList");
    else if (screen === "scheduleConfirm") setScreen("home");
    else setScreen("home");
  }

  const showAuth = screen === "login" || screen === "register" || screen === "forgot";
  const showBottomNav = !showAuth && NAV_SCREENS.includes(screen);

  const bestOffer = productDetails?.offers[0];

  const offerList = (
    <>
      {currentList.length === 0 ? (
        <EmptyState
          message={
            screen === "home"
              ? loading
                ? "Loading deals…"
                : "No discounted deals right now. Check back soon."
              : screen === "imperfectSale"
                ? "No imperfect-sale items right now."
                : "Search by name, category, or EAN barcode."
          }
        />
      ) : null}
      {currentList.map((offer) => (
        <OfferCard
          key={`${offer.productId}-${offer.storeId}-${offer.expiryDate}`}
          name={offer.productName}
          storeName={offer.storeName}
          discountPercent={offer.discountPercent}
          originalPrice={offer.originalPrice}
          discountedPrice={offer.discountedPrice}
          quantity={offer.availableQuantity}
          expiryDate={offer.expiryDate}
          isDamaged={offer.isDamaged}
          barcode={offer.barcode}
          sku={offer.sku}
          imageUrl={offer.imageUrl}
          inList={cartProductIds.has(offer.productId)}
          saved={wishlistProductIds.has(offer.productId)}
          onDetails={() => void loadProduct(offer.productId)}
          onAddCart={() => void addToCart(offer.productId, 1)}
          onWishlist={() => void addToWishlist(offer.productId)}
        />
      ))}
      {listHasMore ? (
        <LoadMoreButton
          label="Load more"
          disabled={loading}
          onPress={() => {
            const next = listPage + 1;
            if (screen === "home") void loadHome(next, true);
            else if (screen === "imperfectSale") void loadImperfectSale(next, true);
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
          <Text style={typography.caption}>Starting NoWasteMart…</Text>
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
          title={screenTitle(screen)}
          subtitle={screenSubtitle(screen)}
          onBack={canGoBack(screen) ? goBack : undefined}
          onSignOut={logout}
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
                <Text style={typography.body}>Enter your email and we will send you a secure link to finish signing up.</Text>
              ) : null}
              <PremiumInput value={email} onChangeText={setEmail} placeholder="Email" keyboardType="email-address" autoCapitalize="none" />
              {screen !== "forgot" && screen !== "register" ? (
                <PremiumInput value={password} onChangeText={setPassword} placeholder="Password" secureTextEntry />
              ) : null}
              <ButtonRow>
                <PrimaryButton
                  label={screen === "login" ? "Sign in" : screen === "register" ? "Send registration link" : "Send reset link"}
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
            {screen === "home" ? (
              <>
                <QuickActionGrid
                  onSearch={() => setScreen("search")}
                  onScan={() => setScannerOpen(true)}
                  onImperfect={() => setScreen("imperfectSale")}
                  onAi={() => setScreen("ai")}
                  onNearby={() => {
                    setScreen("search");
                    void loadNearbyStores();
                  }}
                />
                <FeedHeader label="Today" title="Featured deals" />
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
                <Card>
                  <PremiumInput
                    value={search}
                    onChangeText={setSearch}
                    placeholder="Product name, category, or EAN…"
                    onSubmitEditing={() => void runSearch(1, false)}
                  />
                  <ButtonRow>
                    <PrimaryButton label="Search" onPress={() => void runSearch(1, false)} disabled={loading} />
                    <SecondaryButton label="Scan barcode" onPress={() => setScannerOpen(true)} />
                  </ButtonRow>
                </Card>
                <Card>
                  <SectionTitle>Nearby supermarkets</SectionTitle>
                  <Text style={typography.body}>Find participating stores close to you.</Text>
                  <PrimaryButton label="Use my location" onPress={() => void loadNearbyStores()} disabled={loading} />
                  {nearbyStores.length === 0 ? (
                    <EmptyState message="Tap above to load stores near you." />
                  ) : (
                    nearbyStores.map((store) => (
                      <StoreCard
                        key={store.storeId}
                        name={store.name}
                        city={store.city}
                        address={store.addressLine1}
                        distanceKm={store.distanceKm}
                      />
                    ))
                  )}
                </Card>
                {searchItems.length > 0 || loading ? (
                  <>
                    <FeedHeader label="Results" title="Matching offers" />
                    {offerList}
                  </>
                ) : null}
              </>
            ) : null}

            {screen === "ai" ? (
              <Card>
                <PremiumInput value={query} onChangeText={setQuery} placeholder="e.g. budget high-protein breakfast" multiline />
                <PrimaryButton label="Ask NoWasteMart AI" onPress={() => void askAi()} disabled={loading} />
                {aiResponse ? (
                  <AiResponseCard
                    reply={aiResponse.reply}
                    nutritionNote={aiResponse.nutritionNote}
                    offers={aiResponse.offers.map((o) => ({
                      productId: o.productId,
                      productName: o.productName,
                      storeName: o.storeName,
                      discountedPrice: o.discountedPrice,
                      discountPercent: o.discountPercent,
                    }))}
                    onOpenProduct={(id) => void loadProduct(id)}
                  />
                ) : (
                  <EmptyState message="Ask about diet goals, near-expiry deals, or product ideas." />
                )}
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
                {bestOffer ? (
                  <Text style={{ color: colors.deal, fontSize: 24, fontWeight: "700" }}>
                    {formatAud(bestOffer.discountedPrice)}{" "}
                    <Text style={{ fontSize: 14, color: colors.muted, textDecorationLine: "line-through" }}>
                      {formatAud(productDetails.unitPrice)}
                    </Text>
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
                    {productDetails.offers.map((offer) => (
                      <Text key={`${offer.storeId}-${offer.expiryDate}`} style={typography.body}>
                        {offer.storeName}: {formatAud(offer.discountedPrice)} · {offer.discountPercent}% off · exp {offer.expiryDate.slice(0, 10)}
                      </Text>
                    ))}
                  </>
                ) : null}
                {selectedProductId ? (
                  <ButtonRow>
                    <PrimaryButton
                      label={cartProductIds.has(selectedProductId) ? "✓ On your list" : "Add to list"}
                      onPress={() => void addToCart(selectedProductId, 1)}
                    />
                    <SecondaryButton
                      label={wishlistProductIds.has(selectedProductId) ? "♥ Saved" : "Save"}
                      onPress={() => void addToWishlist(selectedProductId)}
                      active={wishlistProductIds.has(selectedProductId)}
                    />
                  </ButtonRow>
                ) : null}
              </Card>
            ) : null}

            {screen === "shoppingList" ? (
              <Card>
                <Text style={typography.label}>Checkout</Text>
                <SectionTitle>{cart?.storeName ? `From ${cart.storeName}` : "Your order"}</SectionTitle>
                <Text style={typography.body}>One store per cart — pickup or delivery from that store only.</Text>
                {!cart || cart.items.length === 0 ? (
                  <EmptyState message="Your list is empty. Add deals from Home or Search." />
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
                        label={`${FULFILLMENT_LABELS[option.type] ?? "Option"}${option.deliveryFee ? ` · ${formatAud(option.deliveryFee)} fee` : ""}${option.available ? "" : " (unavailable)"}`}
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
                    <PremiumInput value={deliveryCity} onChangeText={setDeliveryCity} placeholder="City" />
                    <PremiumInput value={deliveryPostal} onChangeText={setDeliveryPostal} placeholder="Postcode" />
                    <PremiumInput value={deliveryPhone} onChangeText={setDeliveryPhone} placeholder="Phone (optional)" />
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
                      <Text style={typography.body}>Courier delivery requires online prepayment.</Text>
                    ) : null}
                  </>
                )}

                <PremiumInput value={pickupNotes} onChangeText={setPickupNotes} placeholder="Optional note for the store" multiline />
                <ButtonRow>
                  <SecondaryButton label="Refresh" onPress={() => void openCart()} />
                  <PrimaryButton
                    label="Place order"
                    onPress={() => void placeOrder()}
                    disabled={loading || !cart?.items.length || !fulfillmentOptions.some((o) => o.type === fulfillmentType && o.available)}
                  />
                  <SecondaryButton label="My orders" onPress={() => void loadMyOrders()} />
                </ButtonRow>
              </Card>
            ) : null}

            {screen === "wishlist" ? (
              <Card>
                <Text style={typography.label}>Saved</Text>
                <SectionTitle>Wishlist</SectionTitle>
                {wishlistItems.length === 0 ? (
                  <EmptyState message="Save products you might buy later." />
                ) : (
                  wishlistItems.map((item) => (
                    <WishlistItemRow
                      key={item.productId}
                      name={item.productName}
                      storeName={item.storeName}
                      category={item.category}
                      unitPrice={item.unitPrice}
                      barcode={item.barcode}
                      sku={item.sku}
                      imageUrl={item.imageUrl}
                      onOpen={() => void loadProduct(item.productId)}
                      onAddCart={() => void addToCart(item.productId, 1)}
                      onRemove={() => void removeFromWishlist(item.productId)}
                    />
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
                {lastOrder.paymentRequired ? (
                  <Text style={typography.body}>
                    Payment status: {PAYMENT_STATUS_LABELS[lastOrder.paymentStatus] ?? "Pending"} · Total{" "}
                    {formatAud(lastOrder.totalAmount)}
                  </Text>
                ) : null}
                <VisitCard
                  storeName={lastOrder.storeName}
                  when={formatVisitWhen(lastOrder.plannedPickupAtUtc ?? lastOrder.deliveryEtaUtc ?? lastOrder.placedAtUtc)}
                  status={lastOrder.status}
                  items={lastOrder.items}
                />
                <ButtonRow>
                  {lastOrder.paymentRequired && lastOrder.paymentStatus !== 2 ? (
                    <PrimaryButton
                      label={loading ? "Opening payment…" : "Pay now"}
                      onPress={() => void payForOrder(lastOrder.orderId)}
                      disabled={loading}
                    />
                  ) : null}
                  <PrimaryButton label="My orders" onPress={() => void loadMyOrders()} />
                  <SecondaryButton label="Browse deals" onPress={() => setScreen("home")} />
                </ButtonRow>
              </Card>
            ) : null}

            {screen === "pickupVisits" ? (
              <Card>
                <Text style={typography.label}>History</Text>
                <SectionTitle>My orders</SectionTitle>
                {myOrders.length === 0 ? (
                  <EmptyState message="No orders yet." />
                ) : (
                  myOrders.map((order) => (
                    <View key={order.orderId} style={{ gap: 10, marginBottom: 12 }}>
                      <VisitCard
                        storeName={`${order.storeName} · ${FULFILLMENT_LABELS[order.fulfillmentType] ?? "Order"}`}
                        when={formatVisitWhen(order.plannedPickupAtUtc ?? order.deliveryEtaUtc ?? order.placedAtUtc)}
                        status={order.status}
                        items={order.items}
                      />
                      {order.paymentRequired ? (
                        <Text style={typography.body}>
                          {PAYMENT_STATUS_LABELS[order.paymentStatus] ?? "Payment pending"} · {formatAud(order.totalAmount)}
                        </Text>
                      ) : null}
                      {order.paymentRequired && order.paymentStatus !== 2 ? (
                        <PrimaryButton
                          label="Pay now"
                          onPress={() => void payForOrder(order.orderId)}
                          disabled={loading}
                        />
                      ) : null}
                    </View>
                  ))
                )}
                <ButtonRow>
                  <SecondaryButton label="Back to checkout" onPress={() => setScreen("shoppingList")} />
                </ButtonRow>
              </Card>
            ) : null}
          </ScreenBody>
        )}

        {!showAuth ? <HelpSupport /> : null}
      </ScrollView>

      {showBottomNav ? (
        <BottomNav
          active={bottomNavTab(screen)}
          onHome={() => setScreen("home")}
          onSearch={() => setScreen("search")}
          onList={() => void openCart()}
          onWishlist={() => void openWishlist()}
        />
      ) : null}
    </SafeAreaView>
  );
}
