import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import React, { useEffect, useMemo, useState } from "react";
import { SafeAreaView, ScrollView, Text, View } from "react-native";
import { BarcodeScannerModal } from "./components/BarcodeScannerModal";
import {
  AiResponseCard,
  AmbientBackground,
  BottomNav,
  BrandHeader,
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
  normalizePickupVisit,
  normalizeStore,
  normalizeWishlistItem,
  num,
  pick,
  str,
  type NormalizedOffer,
  type NormalizedPickupVisit,
  type NormalizedStore,
  type NormalizedWishlistItem,
} from "./lib/normalize";
import { colors, shared, typography } from "./theme";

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

  const [pickupVisits, setPickupVisits] = useState<NormalizedPickupVisit[]>([]);
  const [lastScheduledVisit, setLastScheduledVisit] = useState<NormalizedPickupVisit | null>(null);

  const [pickupDate, setPickupDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [pickupTime, setPickupTime] = useState("10:00");
  const [pickupNotes, setPickupNotes] = useState("");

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

  async function schedulePickup() {
    if (!cartStoreId) {
      setError("Add products to your list first.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const planned = new Date(`${pickupDate}T${pickupTime}:00`);
      if (Number.isNaN(planned.getTime())) {
        setError("Enter a valid date and time.");
        return;
      }
      const res = await authedFetch(`/api/customer/cart/schedule-pickup`, {
        method: "POST",
        body: JSON.stringify({
          storeId: cartStoreId,
          plannedPickupAtUtc: planned.toISOString(),
          notes: pickupNotes.trim() || null,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.message ?? body?.title ?? `Could not schedule visit (${res.status})`);
        return;
      }
      setLastScheduledVisit(normalizePickupVisit(body));
      setCart(null);
      setCartStoreId("");
      void AsyncStorage.removeItem("cartStoreId");
      setNotice("Store notified — they'll expect you at your chosen time.");
      setScreen("scheduleConfirm");
    } finally {
      setLoading(false);
    }
  }

  async function loadPickupVisits() {
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(`/api/customer/pickup-visits`, { method: "GET" });
      const body = await res.json().catch(() => []);
      if (!res.ok) {
        setError(`Could not load visits (${res.status})`);
        return;
      }
      setPickupVisits((Array.isArray(body) ? body : []).map(normalizePickupVisit));
      setScreen("pickupVisits");
    } finally {
      setLoading(false);
    }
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

  const showAuth = screen === "login" || screen === "register" || screen === "forgot";
  const showBottomNav = !showAuth && NAV_SCREENS.includes(screen);

  const bestOffer = productDetails?.offers[0];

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
      <ScrollView contentContainerStyle={shared.scroll}>
        <BrandHeader
          subtitle={
            showAuth
              ? "Sign in to unlock near-expiry & imperfect-sale deals"
              : screen === "imperfectSale"
                ? "Imperfect Sale — great value on marked-down stock"
                : "Smart savings on near-expiry deals"
          }
        />

        {loading ? <LoadingSpinner /> : null}
        {notice ? <StatusBanner type="notice" message={notice} /> : null}
        {error ? <StatusBanner type="error" message={error} /> : null}

        {showAuth ? (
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
        ) : (
          <>
            {!NAV_SCREENS.includes(screen) ? (
              <Card>
                <ButtonRow>
                  <SecondaryButton label="← Back to deals" onPress={() => setScreen("home")} />
                  <SecondaryButton label="Sign out" onPress={logout} />
                </ButtonRow>
              </Card>
            ) : (
              <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
                <SecondaryButton label="Sign out" onPress={logout} compact />
              </View>
            )}

            {screen === "search" ? (
              <>
                <Card>
                  <Text style={typography.label}>Discover</Text>
                  <SectionTitle>Search offers</SectionTitle>
                  <PremiumInput value={search} onChangeText={setSearch} placeholder="Product name, category, or EAN…" onSubmitEditing={() => void runSearch(1, false)} />
                  <ButtonRow>
                    <PrimaryButton label="Search" onPress={() => void runSearch(1, false)} disabled={loading} />
                    <SecondaryButton label="Scan EAN" onPress={() => setScannerOpen(true)} />
                  </ButtonRow>
                </Card>
                <Card>
                  <Text style={typography.label}>Stores</Text>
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
              </>
            ) : null}

            {screen === "ai" ? (
              <Card>
                <Text style={typography.label}>Assistant</Text>
                <SectionTitle>AI shopping guide</SectionTitle>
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

            {screen === "home" || screen === "imperfectSale" || screen === "search" ? (
              <Card>
                <Text style={typography.label}>
                  {screen === "home" ? "Today" : screen === "imperfectSale" ? "Imperfect Sale" : "Results"}
                </Text>
                <SectionTitle>
                  {screen === "home" ? "Featured deals" : screen === "imperfectSale" ? "Imperfect Sale picks" : "Search results"}
                </SectionTitle>
                {screen === "imperfectSale" ? (
                  <Text style={typography.body}>Packaging dents, short-dated, or clearance lines — same quality, lower price.</Text>
                ) : null}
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
                  <Text style={{ color: colors.goldBright, fontSize: 24, fontWeight: "700" }}>
                    {formatAud(bestOffer.discountedPrice)}{" "}
                    <Text style={{ fontSize: 14, color: colors.muted, textDecorationLine: "line-through" }}>
                      {formatAud(productDetails.unitPrice)}
                    </Text>
                  </Text>
                ) : (
                  <Text style={{ color: colors.goldBright, fontSize: 24, fontWeight: "700" }}>{formatAud(productDetails.unitPrice)}</Text>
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
                <Text style={typography.label}>Your list</Text>
                <SectionTitle>{cart?.storeName ? `Collect at ${cart.storeName}` : "Collect in store"}</SectionTitle>
                <Text style={typography.body}>Pick when you will visit to pay and collect. The store owner is notified automatically.</Text>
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
                <Text style={typography.label}>When will you visit?</Text>
                <PremiumInput value={pickupDate} onChangeText={setPickupDate} placeholder="YYYY-MM-DD" />
                <PremiumInput value={pickupTime} onChangeText={setPickupTime} placeholder="HH:MM (24h)" />
                <PremiumInput value={pickupNotes} onChangeText={setPickupNotes} placeholder="Optional note for the store" multiline />
                <ButtonRow>
                  <SecondaryButton label="Refresh" onPress={() => void openCart()} />
                  <PrimaryButton label="Notify store" onPress={() => void schedulePickup()} disabled={loading || !cart?.items.length} />
                  <SecondaryButton label="My visits" onPress={() => void loadPickupVisits()} />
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

            {screen === "scheduleConfirm" && lastScheduledVisit ? (
              <Card>
                <Text style={typography.label}>Scheduled</Text>
                <SectionTitle>Visit confirmed</SectionTitle>
                <Text style={typography.body}>The store has been notified. Pay and collect your items when you arrive.</Text>
                <VisitCard
                  storeName={lastScheduledVisit.storeName}
                  when={formatVisitWhen(lastScheduledVisit.plannedPickupAtUtc)}
                  status={lastScheduledVisit.status}
                  items={lastScheduledVisit.items}
                />
                <ButtonRow>
                  <PrimaryButton label="My visits" onPress={() => void loadPickupVisits()} />
                  <SecondaryButton label="Browse deals" onPress={() => setScreen("home")} />
                </ButtonRow>
              </Card>
            ) : null}

            {screen === "pickupVisits" ? (
              <Card>
                <Text style={typography.label}>History</Text>
                <SectionTitle>Scheduled visits</SectionTitle>
                {pickupVisits.length === 0 ? (
                  <EmptyState message="No pickup visits yet." />
                ) : (
                  pickupVisits.map((visit) => (
                    <VisitCard
                      key={visit.visitId}
                      storeName={visit.storeName}
                      when={formatVisitWhen(visit.plannedPickupAtUtc)}
                      status={visit.status}
                      items={visit.items}
                    />
                  ))
                )}
                <ButtonRow>
                  <SecondaryButton label="Back to list" onPress={() => setScreen("shoppingList")} />
                </ButtonRow>
              </Card>
            ) : null}
          </>
        )}

        <HelpSupport />
      </ScrollView>

      {showBottomNav ? (
        <BottomNav
          active={screen}
          onHome={() => setScreen("home")}
          onImperfectSale={() => setScreen("imperfectSale")}
          onSearch={() => setScreen("search")}
          onAi={() => setScreen("ai")}
          onList={() => void openCart()}
          onWishlist={() => void openWishlist()}
        />
      ) : null}
    </SafeAreaView>
  );
}
