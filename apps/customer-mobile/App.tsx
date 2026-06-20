import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useEffect, useMemo, useState } from "react";
import { SafeAreaView, ScrollView, Text, View } from "react-native";
import {
  AmbientBackground,
  BottomNav,
  BrandHeader,
  ButtonRow,
  Card,
  HelpSupport,
  JsonPanel,
  LoadingSpinner,
  OfferCard,
  PremiumInput,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
  StatusBanner,
} from "./components/ui";
import { formatAud } from "./lib/currency";
import { colors, shared, typography } from "./theme";

const API = process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://localhost:5080";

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
  role?: string;
  Role?: string;
};

type Offer = {
  productId: string;
  productName: string;
  category: string;
  storeId: string;
  storeName: string;
  originalPrice: number;
  discountedPrice: number;
  discountPercent: number;
  availableQuantity: number;
  expiryDate: string;
  isDamaged: boolean;
};

const NAV_SCREENS: Screen[] = ["home", "imperfectSale", "search", "ai", "shoppingList", "wishlist"];

function authTitle(screen: Screen): string {
  if (screen === "login") return "Sign in";
  if (screen === "register") return "Create account";
  return "Reset password";
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [screen, setScreen] = useState<Screen>("login");

  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");

  const [query, setQuery] = useState("high protein low sugar snacks");
  const [search, setSearch] = useState("");

  const [homeItems, setHomeItems] = useState<Offer[]>([]);
  const [imperfectSaleItems, setImperfectSaleItems] = useState<Offer[]>([]);
  const [searchItems, setSearchItems] = useState<Offer[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [productDetails, setProductDetails] = useState<Record<string, unknown> | null>(null);

  const [aiResponse, setAiResponse] = useState<Record<string, unknown> | null>(null);

  const [cartStoreId, setCartStoreId] = useState("");
  const [cart, setCart] = useState<Record<string, unknown> | null>(null);

  const [wishlist, setWishlist] = useState<Record<string, unknown> | null>(null);

  const [pickupVisits, setPickupVisits] = useState<unknown[]>([]);
  const [lastScheduledVisit, setLastScheduledVisit] = useState<Record<string, unknown> | null>(null);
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

      setAccessToken(token);
      setRefreshToken(refresh);

      setScreen(token ? "home" : "login");
      setBooting(false);
    }

    init();
  }, []);

  useEffect(() => {
    if (screen === "home" && accessToken) {
      void loadHome();
    }
    if (screen === "imperfectSale" && accessToken) {
      void loadImperfectSale();
    }
  }, [screen, accessToken]);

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

    const refreshed = (await refreshRes.json()) as AuthResponse;
    await saveTokens(refreshed);

    return authedFetch(path, init, false);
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
        "If this email can be registered, we sent a sign-up link. Open it on your phone or computer to finish creating your account, then sign in here."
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

  async function loadHome() {
    setLoading(true);
    setError(null);

    try {
      const res = await authedFetch(`/api/customer/home?page=1&pageSize=20`, { method: "GET" });
      const body = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(`Home load failed (${res.status})`);
        return;
      }

      const items = body.items ?? body.Items ?? [];
      setHomeItems(items);
      setNotice(`${items.length} deal${items.length === 1 ? "" : "s"} near you`);
    } finally {
      setLoading(false);
    }
  }

  async function loadImperfectSale() {
    setLoading(true);
    setError(null);

    try {
      const res = await authedFetch(`/api/customer/imperfect-sale?page=1&pageSize=20`, { method: "GET" });
      const body = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(`Imperfect Sale load failed (${res.status})`);
        return;
      }

      const items = body.items ?? body.Items ?? [];
      setImperfectSaleItems(items);
      setNotice(`${items.length} imperfect-sale item${items.length === 1 ? "" : "s"}`);
    } finally {
      setLoading(false);
    }
  }

  async function runSearch() {
    setLoading(true);
    setError(null);

    try {
      const q = encodeURIComponent(search);
      const res = await authedFetch(`/api/customer/search?q=${q}&page=1&pageSize=20`, { method: "GET" });
      const body = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(`Search failed (${res.status})`);
        return;
      }

      const items = body.items ?? body.Items ?? [];
      setSearchItems(items);
      setNotice(`Found ${items.length} offer${items.length === 1 ? "" : "s"}`);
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

      setProductDetails(body);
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

      setAiResponse(body);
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
        setError(`Add to cart failed (${res.status})`);
        return;
      }

      setCart(body);
      setCartStoreId(String(body.storeId ?? body.StoreId ?? ""));
      setNotice("Added to your list");
    } finally {
      setLoading(false);
    }
  }

  async function openCart() {
    if (!cartStoreId) {
      setError("Add a product first to start your list.");
      setScreen("shoppingList");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await authedFetch(`/api/customer/cart?storeId=${cartStoreId}`, { method: "GET" });
      const body = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(`Shopping list load failed (${res.status})`);
        return;
      }

      setCart(body);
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
        setError(`Add to wishlist failed (${res.status})`);
        return;
      }

      setWishlist(body);
      setNotice("Saved to wishlist");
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

      setWishlist(body);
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

      setLastScheduledVisit(body);
      setCart(null);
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

      setPickupVisits(Array.isArray(body) ? body : []);
      setScreen("pickupVisits");
    } finally {
      setLoading(false);
    }
  }

  const currentList = useMemo(() => {
    if (screen === "home") return homeItems;
    if (screen === "imperfectSale") return imperfectSaleItems;
    if (screen === "search") return searchItems;
    return [];
  }, [screen, homeItems, imperfectSaleItems, searchItems]);

  const showAuth = screen === "login" || screen === "register" || screen === "forgot";
  const showBottomNav = !showAuth && NAV_SCREENS.includes(screen);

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
              <Text style={typography.body}>
                Enter your email and we will send you a secure link to finish signing up.
              </Text>
            ) : null}

            <PremiumInput
              value={email}
              onChangeText={setEmail}
              placeholder="Email"
              keyboardType="email-address"
              autoCapitalize="none"
            />
            {screen !== "forgot" && screen !== "register" ? (
              <PremiumInput
                value={password}
                onChangeText={setPassword}
                placeholder="Password"
                secureTextEntry
              />
            ) : null}

            <ButtonRow>
              <PrimaryButton
                label={
                  screen === "login"
                    ? "Sign in"
                    : screen === "register"
                      ? "Send registration link"
                      : "Send reset link"
                }
                onPress={screen === "login" ? login : screen === "register" ? register : forgotPassword}
                disabled={loading}
              />
              {screen !== "forgot" ? (
                <SecondaryButton
                  label={screen === "login" ? "Register" : "Sign in"}
                  onPress={() => setScreen(screen === "login" ? "register" : "login")}
                />
              ) : (
                <SecondaryButton label="Back to sign in" onPress={() => setScreen("login")} />
              )}
              {screen === "login" ? (
                <SecondaryButton label="Forgot?" onPress={() => setScreen("forgot")} />
              ) : null}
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
              <Card>
                <Text style={typography.label}>Discover</Text>
                <SectionTitle>Search offers</SectionTitle>
                <PremiumInput
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Product name, category, or scan EAN…"
                  onSubmitEditing={runSearch}
                />
                <PrimaryButton label="Search" onPress={runSearch} disabled={loading} />
              </Card>
            ) : null}

            {screen === "ai" ? (
              <Card>
                <Text style={typography.label}>Assistant</Text>
                <SectionTitle>AI shopping guide</SectionTitle>
                <PremiumInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="e.g. budget high-protein breakfast"
                  multiline
                />
                <PrimaryButton label="Ask NoWasteMart AI" onPress={askAi} disabled={loading} />
                <JsonPanel data={aiResponse} />
              </Card>
            ) : null}

            {screen === "home" || screen === "imperfectSale" || screen === "search" ? (
              <Card>
                <Text style={typography.label}>
                  {screen === "home" ? "Today" : screen === "imperfectSale" ? "Imperfect Sale" : "Results"}
                </Text>
                <SectionTitle>
                  {screen === "home"
                    ? "Featured deals"
                    : screen === "imperfectSale"
                      ? "Imperfect Sale picks"
                      : "Search results"}
                </SectionTitle>
                {screen === "imperfectSale" ? (
                  <Text style={typography.body}>
                    Packaging dents, short-dated, or clearance lines — same quality, lower price.
                  </Text>
                ) : null}
                {currentList.length === 0 ? (
                  <Text style={typography.caption}>
                    {screen === "home"
                      ? "Loading deals…"
                      : screen === "imperfectSale"
                        ? "No imperfect-sale items right now."
                        : "Search to find offers."}
                  </Text>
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
                    expiryDate={offer.expiryDate}
                    isDamaged={offer.isDamaged}
                    onDetails={() => loadProduct(offer.productId)}
                    onAddCart={() => addToCart(offer.productId, 1)}
                    onWishlist={() => addToWishlist(offer.productId)}
                  />
                ))}
              </Card>
            ) : null}

            {screen === "product" && productDetails ? (
              <Card>
                <Text style={typography.label}>Product</Text>
                <SectionTitle>
                  {String(productDetails.name ?? productDetails.Name ?? "Details")}
                </SectionTitle>
                {productDetails.discountedPrice != null || productDetails.DiscountedPrice != null ? (
                  <Text style={{ color: colors.goldBright, fontSize: 24, fontWeight: "700" }}>
                    {formatAud(
                      Number(productDetails.discountedPrice ?? productDetails.DiscountedPrice ?? 0),
                    )}
                  </Text>
                ) : null}
                <JsonPanel data={productDetails} />
                {selectedProductId ? (
                  <ButtonRow>
                    <PrimaryButton
                      label="Add to list"
                      onPress={() => addToCart(selectedProductId, 1)}
                    />
                    <SecondaryButton
                      label="Save"
                      onPress={() => addToWishlist(selectedProductId)}
                    />
                  </ButtonRow>
                ) : null}
              </Card>
            ) : null}

            {screen === "shoppingList" ? (
              <Card>
                <Text style={typography.label}>Your list</Text>
                <SectionTitle>Collect in store</SectionTitle>
                <Text style={typography.body}>
                  Add deals, pick when you will visit to pay and collect. The store owner is notified
                  automatically.
                </Text>
                <JsonPanel data={cart} />
                <Text style={typography.label}>When will you visit?</Text>
                <PremiumInput
                  value={pickupDate}
                  onChangeText={setPickupDate}
                  placeholder="YYYY-MM-DD"
                />
                <PremiumInput
                  value={pickupTime}
                  onChangeText={setPickupTime}
                  placeholder="HH:MM (24h)"
                />
                <PremiumInput
                  value={pickupNotes}
                  onChangeText={setPickupNotes}
                  placeholder="Optional note for the store"
                  multiline
                />
                <ButtonRow>
                  <SecondaryButton label="Refresh" onPress={openCart} />
                  <PrimaryButton label="Notify store" onPress={schedulePickup} disabled={loading} />
                  <SecondaryButton label="My visits" onPress={loadPickupVisits} />
                </ButtonRow>
              </Card>
            ) : null}

            {screen === "wishlist" ? (
              <Card>
                <Text style={typography.label}>Saved</Text>
                <SectionTitle>Wishlist</SectionTitle>
                <JsonPanel data={wishlist} />
              </Card>
            ) : null}

            {screen === "scheduleConfirm" ? (
              <Card>
                <Text style={typography.label}>Scheduled</Text>
                <SectionTitle>Visit confirmed</SectionTitle>
                <Text style={typography.body}>
                  The store has been notified. Pay and collect your items when you arrive.
                </Text>
                <JsonPanel data={lastScheduledVisit} />
                <ButtonRow>
                  <PrimaryButton label="My visits" onPress={loadPickupVisits} />
                  <SecondaryButton label="Browse deals" onPress={() => setScreen("home")} />
                </ButtonRow>
              </Card>
            ) : null}

            {screen === "pickupVisits" ? (
              <Card>
                <Text style={typography.label}>History</Text>
                <SectionTitle>Scheduled visits</SectionTitle>
                <JsonPanel data={pickupVisits} />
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
          onList={openCart}
          onWishlist={openWishlist}
        />
      ) : null}
    </SafeAreaView>
  );
}
