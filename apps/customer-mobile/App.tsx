import AsyncStorage from "@react-native-async-storage/async-storage";
import { handleURLCallback, StripeProvider } from "@stripe/stripe-react-native";
import * as Linking from "expo-linking";
import { Image as ExpoImage } from "expo-image";
import { displayImageUrl } from "./lib/images";
import { FeedScrollProvider, useFeedScrollApi } from "./lib/feedScroll";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, AppState, BackHandler, Keyboard, PanResponder, Platform, Pressable, ScrollView, Share, StatusBar, Text, View, type ScrollViewInstance } from "react-native";
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { BarcodeScannerModal } from "./components/BarcodeScannerModal";
import { ScanStorePickerModal, type ScanStoreChoice } from "./components/ScanStorePickerModal";
import type { PromoBannerItem } from "./components/PromoBannerCarousel";
import type { OfferFeedHandlers } from "./components/OfferFeed";
import { AppTopBar, CatalogSearchBar, ScreenBody, TabBrandHeader, type CatalogSearchMode, type SearchSuggestion } from "./components/layout";
import {
  AmbientBackground,
  BottomNav,
  BrandLoading,
  ErrorDialog,
  HelpSupport,
} from "./components/ui";
import {
  AccountScreen,
  GroupDetailScreen,
  GroupJoinScreen,
  GroupsScreen,
  AuthScreen,
  BuyListScreen,
  CartScreen,
  CategoriesScreen,
  DealsScreen,
  EnquiryScreen,
  HomeScreen,
  HomeSearchBar,
  ImperfectSaleScreen,
  OrderDetailsScreen,
  PayOrderScreen,
  PickupVisitsScreen,
  ProductScreen,
  ScheduleConfirmScreen,
  SearchScreen,
  StoreCatalogScreen,
  StoreDetailsScreen,
  type AuthScreenName,
  type CatalogCardOffer,
  type StoreTab,
} from "./screens";
import {
  clearCartCache,
  loadCachedCart,
  loadCachedCartStoreId,
  persistCartSnapshot,
} from "./lib/cartCache";
import { loadHomeFeedCache, saveHomeFeedCache } from "./lib/homeFeedCache";
import { mergeAllCategories } from "./lib/categoryIcons";
import { toCustomerProductName } from "./lib/displayName";
import { CUSTOMER_APP_TAGLINE } from "./lib/brand";
import { DOORDASH_ENABLED } from "./lib/features";
import { APP_ONLY_OFFERS_NOTICE } from "./lib/copy";
import { installGlobalErrorHandlers, reportCrash } from "./lib/crashReporting";
import { DEFAULT_FETCH_TIMEOUT_MS, describeCaughtError, describeHttpError, resilientFetch } from "./lib/network";
import { getLocationFix, geocodeDeliveryAddress, reverseGeocodeCoords, openAppSettings } from "./lib/location";
import {
  clearRecentSearches,
  loadRecentSearches,
  pushRecentSearch,
} from "./lib/recentSearches";
import {
  groupInviteLink,
  joinTokenFromUrl,
  pathWithoutJoinToken,
  myGroupItem,
  nativeGroupJoinUrl,
  normalizeGroupDetail,
  normalizeGroupSummary,
  normalizeInvitePreview,
  othersWhoAddedProduct,
  accessTokenExpiresAtMs,
  userIdFromAccessToken,
  type GroupDetail,
  type GroupInvitePreview,
  type GroupSummary,
} from "./lib/groups";
import {
  normalizeAccountProfile,
  normalizeAddress,
  normalizeCartItem,
  normalizeOffer,
  normalizeOrder,
  normalizeFulfillmentOption,
  normalizePickupHoursDays,
  normalizeStore,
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
import { formatFixed } from "./lib/currency";
import { phoneValidationMessage } from "./lib/phone";
import { pickupOutsideStoreHours } from "./lib/storeHours";
import { ensureNotificationPermission, hasRegisteredPushToken, registerForPushNotifications } from "./lib/push";
import { colors, shared, spacing, typography } from "./theme";
import { preloadStripe } from "./lib/preloadStripe";
import { confirmAction } from "./lib/confirm";
import { confirmOrderPayment, presentNativePayment, refreshOrder } from "./lib/stripeCheckout";
import { useForceUpdate } from "./lib/appUpdate";
import { ForceUpdateScreen } from "./components/ForceUpdateScreen";

installGlobalErrorHandlers();

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, { message: string | null }> {
  state = { message: null as string | null };

  static getDerivedStateFromError(error: unknown) {
    const message = error instanceof Error ? error.message : "Something went wrong while opening InfiCart.";
    return { message };
  }

  render() {
    if (!this.state.message) return this.props.children;
    return (
      <View style={{ flex: 1, justifyContent: "center", padding: 24, backgroundColor: "#FFFFFF" }}>
        <Text style={{ fontSize: 18, fontWeight: "700", color: "#0F172A" }}>InfiCart couldn't open</Text>
        <Text style={{ marginTop: 8, fontSize: 14, lineHeight: 21, color: "#334155" }}>{this.state.message}</Text>
        <Pressable
          onPress={() => this.setState({ message: null })}
          style={{
            marginTop: 20,
            alignSelf: "flex-start",
            backgroundColor: "#0B3A5B",
            paddingHorizontal: 16,
            paddingVertical: 10,
            borderRadius: 8,
          }}
        >
          <Text style={{ color: "#FFFFFF", fontWeight: "600" }}>Try again</Text>
        </Pressable>
      </View>
    );
  }
}

const API = process.env.EXPO_PUBLIC_API_BASE_URL ?? "https://api.nowastemart.com";
const PAGE_SIZE = 24;
const ORDER_POLL_MS = 15000;
const STRIPE_MERCHANT_ID = "merchant.com.nowastemart.customer";
const ACCOUNT_PROFILE_CACHE_KEY = "inficart.accountProfile";

async function loadCachedAccountProfile(): Promise<NormalizedAccountProfile | null> {
  try {
    const raw = await AsyncStorage.getItem(ACCOUNT_PROFILE_CACHE_KEY);
    if (!raw) return null;
    const profile = normalizeAccountProfile(JSON.parse(raw));
    return profile.userId ? profile : null;
  } catch {
    return null;
  }
}

async function persistAccountProfile(profile: NormalizedAccountProfile): Promise<void> {
  try {
    await AsyncStorage.setItem(ACCOUNT_PROFILE_CACHE_KEY, JSON.stringify(profile));
  } catch {
    // Cache is best-effort.
  }
}

async function clearCachedAccountProfile(): Promise<void> {
  try {
    await AsyncStorage.removeItem(ACCOUNT_PROFILE_CACHE_KEY);
  } catch {
    // ignore
  }
}

export default function App() {
  const [publishableKey, setPublishableKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await resilientFetch(`${API}/api/payments/config`);
        const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        const key = String(body.publishableKey ?? body.PublishableKey ?? "");
        if (!cancelled) {
          setPublishableKey(key);
          if (Platform.OS === "web" && key) preloadStripe(key);
        }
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
      <SafeAreaProvider>
        <View style={shared.phoneShellOuter}>
          <View style={shared.phoneShellInner}>
            <SafeAreaView style={[shared.safe, shared.center]} edges={["top", "right", "bottom", "left"]}>
              <BrandLoading />
            </SafeAreaView>
          </View>
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
    <AppErrorBoundary>
      <StripeProvider
        publishableKey={publishableKey || "pk_placeholder"}
        merchantIdentifier={STRIPE_MERCHANT_ID}
        urlScheme="nowastemart"
      >
        <AppRoot />
      </StripeProvider>
    </AppErrorBoundary>
    </SafeAreaProvider>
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
  | "categories"
  | "product"
  | "shoppingList"
  | "buyList"
  | "enquiries"
  | "pickupVisits"
  | "orderDetails"
  | "scheduleConfirm"
  | "payOrder"
  | "account"
  | "groups"
  | "group"
  | "groupJoin"
  | "storeDetails"
  | "storeCatalog";

type AuthResponse = {
  accessToken?: string;
  AccessToken?: string;
  refreshToken?: string;
  RefreshToken?: string;
};

function isPlaceholderAppleEmail(email: string | null | undefined): boolean {
  return !!email && email.toLowerCase().endsWith("@appleid.local");
}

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

const NAV_SCREENS: Screen[] = ["home", "deals", "imperfectSale", "search", "shoppingList", "pickupVisits", "enquiries"];
/** Bottom-tab roots replace the stack instead of pushing (avoids Android back-stack junk). */
const TAB_ROOT_SCREENS: Screen[] = [...NAV_SCREENS, "account", "buyList", "groups"];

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
    case "categories":
      return "Categories";
    case "shoppingList":
      return "Checkout";
    case "buyList":
      return "Shopping list";
    case "enquiries":
      return "Queries";
    case "product":
      return "Product";
    case "pickupVisits":
      return "My orders";
    case "orderDetails":
      return "Order details";
    case "scheduleConfirm":
      return "Visit scheduled";
    case "payOrder":
      return "Pay";
    case "account":
      return "Account";
    case "groups":
      return "Group Cart";
    case "group":
      return "Group Cart";
    case "groupJoin":
      return "Join Group Cart";
    case "storeDetails":
      return "Store details";
    case "storeCatalog":
      return "Store";
    default:
      return "Inficart";
  }
}

function bottomNavTab(screen: Screen): "home" | "deals" | "imperfect" | "list" | "groups" | "orders" | null {
  if (screen === "buyList") return "list";
  if (screen === "imperfectSale") return "imperfect";
  if (screen === "groups" || screen === "group" || screen === "groupJoin") return "groups";
  if (screen === "pickupVisits" || screen === "orderDetails") return "orders";
  if (screen === "deals") return "deals";
  if (screen === "home" || screen === "search" || screen === "categories") return "home";
  return null;
}

function canGoBack(screen: Screen): boolean {
  return screen === "product" || screen === "orderDetails" || screen === "scheduleConfirm"
    || screen === "payOrder"
    || screen === "imperfectSale" || screen === "account" || screen === "storeDetails"
    || screen === "storeCatalog" || screen === "categories" || screen === "buyList";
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
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const showSub = Keyboard.addListener(showEvent, () => setKeyboardOpen(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardOpen(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);
  const feedScroll = useFeedScrollApi();
  const [navStack, setNavStack] = useState<Screen[]>(["login"]);
  const screen = navStack[navStack.length - 1] ?? "login";
  const forceUpdate = useForceUpdate(screen === "payOrder" || screen === "scheduleConfirm");
  const skipPopstate = useRef(false);
  const navStackRef = useRef(navStack);
  const goBackRef = useRef<() => void>(() => {});
  const mainScrollRef = useRef<ScrollViewInstance>(null);
  const scrollOffsetsRef = useRef<Partial<Record<Screen, number>>>({});
  const prevScreenRef = useRef<Screen>(screen);
  const pendingRestoreYRef = useRef<number | null>(null);
  const skipListReloadRef = useRef(false);
  const edgeSwipe = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        gesture.dx > 14 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.2,
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dx > 56) goBackRef.current();
      },
    })
  ).current;
  navStackRef.current = navStack;

  // One shared ScrollView backs every tab. Reset to top on most navigations so a
  // deep Home/Deals scroll doesn't leave Account/Orders stuck at the footer —
  // but when leaving a product, restore the list position the shopper left.
  useEffect(() => {
    const prev = prevScreenRef.current;
    prevScreenRef.current = screen;

    const restoreY = (y: number) => {
      pendingRestoreYRef.current = y;
      const apply = () => {
        if (pendingRestoreYRef.current == null) return;
        mainScrollRef.current?.scrollTo({ y: pendingRestoreYRef.current, animated: false });
        feedScroll.publish(pendingRestoreYRef.current);
      };
      requestAnimationFrame(() => {
        apply();
        requestAnimationFrame(apply);
      });
      setTimeout(() => {
        apply();
        pendingRestoreYRef.current = null;
      }, 350);
    };

    if (prev === "product" && screen !== "product") {
      skipListReloadRef.current = true;
      restoreY(scrollOffsetsRef.current[screen] ?? 0);
      return;
    }

    pendingRestoreYRef.current = null;
    mainScrollRef.current?.scrollTo({ y: 0, animated: false });
    feedScroll.publish(0);
  }, [screen]);

  const pendingJoinTokenRef = useRef<string | null>(null);
  const joinSignInRef = useRef(false);
  const consumedJoinTokenRef = useRef<string | null>(null);
  const syncWebHistory = useCallback((nextScreen: Screen, mode: "push" | "replace") => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    skipPopstate.current = true;
    const authScreen = nextScreen === "login" || nextScreen === "register" || nextScreen === "forgot";
    // Keep the invite URL while sign-in is open so a refresh can resume the same invite.
    const joinToken =
      pendingJoinTokenRef.current && (nextScreen === "groupJoin" || authScreen)
        ? pendingJoinTokenRef.current
        : null;
    const host = window.location.hostname;
    const useJoinPath = Boolean(joinToken) && (host === "www.nowastemart.com" || host === "nowastemart.com");
    const joinPath = useJoinPath
      ? `${window.location.pathname.replace(/\/join\/[A-Za-z0-9]+\/?$/, "").replace(/\/$/, "")}/join/${joinToken}`
      : null;
    const hash =
      nextScreen === "groupJoin" && joinToken && !useJoinPath
        ? `#/join/${joinToken}`
        : nextScreen === "groupJoin" && joinToken
          ? ""
          : `#/${nextScreen}`;
    const url = joinPath
      ? `${joinPath}${window.location.search}${hash}`
      : `${pathWithoutJoinToken(window.location.pathname)}${window.location.search}${hash}`;
    const state = { screen: nextScreen, depth: navStackRef.current.length };
    try {
      if (mode === "replace") window.history.replaceState(state, "", url);
      else window.history.pushState(state, "", url);
    } catch {
      // ignore
    }
    queueMicrotask(() => {
      skipPopstate.current = false;
    });
  }, []);

  const applyStack = useCallback((nextStack: Screen[]) => {
    const leaving = navStackRef.current[navStackRef.current.length - 1];
    const entering = nextStack[nextStack.length - 1];
    if (
      (leaving === "storeCatalog" || leaving === "storeDetails") &&
      entering !== "storeCatalog" &&
      entering !== "storeDetails"
    ) {
      setStoreCatalogStoreId("");
      setStoreCatalogProductIds([]);
      setStoreSelectedCategory(null);
    }
    navStackRef.current = nextStack.length ? nextStack : ["home"];
    setNavStack(navStackRef.current);
  }, []);

  const setScreen = useCallback(
    (next: Screen, opts?: { forcePush?: boolean }) => {
      const prev = navStackRef.current;
      const isAuth = next === "login" || next === "register" || next === "forgot";
      const fromAuth =
        prev.length === 1 && (prev[0] === "login" || prev[0] === "register" || prev[0] === "forgot");
      const isTabRoot = TAB_ROOT_SCREENS.includes(next);
      const forcePush = Boolean(opts?.forcePush);
      const top = prev[prev.length - 1];
      let nextStack: Screen[];
      if (isAuth || fromAuth) nextStack = [next];
      else if (isTabRoot && !forcePush) nextStack = [next];
      else if (top === next) nextStack = prev;
      else nextStack = [...prev, next];
      const replaceHistory =
        nextStack === prev || isAuth || fromAuth || (isTabRoot && !forcePush);
      navStackRef.current = nextStack;
      setNavStack(nextStack);
      syncWebHistory(next, replaceHistory ? "replace" : "push");
    },
    [syncWebHistory]
  );

  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);
  const accessTokenRef = useRef<string | null>(null);
  const refreshTokenRef = useRef<string | null>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [registrationOtp, setRegistrationOtp] = useState("");
  const [registrationOtpSent, setRegistrationOtpSent] = useState(false);
  const [registrationAddPassword, setRegistrationAddPassword] = useState(false);
  const [registrationLinkProvider, setRegistrationLinkProvider] = useState("Google");
  const [search, setSearch] = useState("");
  const [searchMode, setSearchMode] = useState<CatalogSearchMode>("products");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  /** Category filter while browsing one store — must not touch home/search category. */
  const [storeSelectedCategory, setStoreSelectedCategory] = useState<string | null>(null);
  const [categories, setCategories] = useState<{ name: string; offerCount: number }[]>([]);
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [groupDetail, setGroupDetail] = useState<GroupDetail | null>(null);
  const [groupNameDraft, setGroupNameDraft] = useState("");
  const [shoppingGroupId, setShoppingGroupId] = useState<string | null>(null);
  const [shoppingGroupName, setShoppingGroupName] = useState("");
  const [checkoutGroupOrderId, setCheckoutGroupOrderId] = useState<string | null>(null);
  const checkoutGroupOrderIdRef = useRef<string | null>(null);
  checkoutGroupOrderIdRef.current = checkoutGroupOrderId;
  const [pendingJoinToken, setPendingJoinToken] = useState<string | null>(null);
  pendingJoinTokenRef.current = pendingJoinToken;
  const [joinPreview, setJoinPreview] = useState<GroupInvitePreview | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const scannerOpenRef = useRef(false);
  scannerOpenRef.current = scannerOpen;
  const [pendingScanBarcode, setPendingScanBarcode] = useState("");
  const [scanStorePickerOpen, setScanStorePickerOpen] = useState(false);
  const [scanNearbyStores, setScanNearbyStores] = useState<NormalizedStore[]>([]);
  const [scanNearbyLoading, setScanNearbyLoading] = useState(false);
  const [scanNearbyError, setScanNearbyError] = useState<string | null>(null);

  const [homeItems, setHomeItems] = useState<NormalizedOffer[]>([]);
  const [homeBanners, setHomeBanners] = useState<PromoBannerItem[]>([]);
  const [bannersLoading, setBannersLoading] = useState(false);
  const [storeBanners, setStoreBanners] = useState<PromoBannerItem[]>([]);
  const storeBannersGen = useRef(0);
  const [checkoutSuggestions, setCheckoutSuggestions] = useState<CatalogCardOffer[]>([]);
  const [checkoutSuggestionsLoading, setCheckoutSuggestionsLoading] = useState(false);
  const checkoutSuggestionsGen = useRef(0);
  const [homePage, setHomePage] = useState(1);
  const [homeHasMore, setHomeHasMore] = useState(false);
  const [homeShowAllProducts, setHomeShowAllProducts] = useState(false);
  const [dealItems, setDealItems] = useState<NormalizedOffer[]>([]);
  const [dealPage, setDealPage] = useState(1);
  const [dealHasMore, setDealHasMore] = useState(false);
  const [dealsLoading, setDealsLoading] = useState(false);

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
  const [storeCatalogQuery, setStoreCatalogQuery] = useState("");

  const [searchItems, setSearchItems] = useState<NormalizedOffer[]>([]);
  const [searchPage, setSearchPage] = useState(1);
  const [searchHasMore, setSearchHasMore] = useState(false);
  const [categoryFilterItems, setCategoryFilterItems] = useState<NormalizedOffer[]>([]);
  const [categoryFilterPage, setCategoryFilterPage] = useState(1);
  const [categoryFilterHasMore, setCategoryFilterHasMore] = useState(false);
  const [usingCategoryFilter, setUsingCategoryFilter] = useState(false);
  const categoryFilterGen = useRef(0);
  const categoryFilterRef = useRef<string[]>([]);

  const [nearbyStores, setNearbyStores] = useState<NormalizedStore[]>([]);
  const [storeSearch, setStoreSearch] = useState("");
  const [storeSearchResults, setStoreSearchResults] = useState<NormalizedStore[]>([]);
  const [selectedStore, setSelectedStore] = useState<NormalizedStore | null>(null);
  const [storeTab, setStoreTab] = useState<StoreTab>("products");
  const [searchSuggestions, setSearchSuggestions] = useState<SearchSuggestion[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const suggestSeq = useRef(0);
  const searchRef = useRef(search);
  const storeSearchRef = useRef(storeSearch);
  const storeCatalogQueryRef = useRef(storeCatalogQuery);
  searchRef.current = search;
  storeSearchRef.current = storeSearch;
  storeCatalogQueryRef.current = storeCatalogQuery;

  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [selectedProductStoreId, setSelectedProductStoreId] = useState("");
  const [productReturnScreen, setProductReturnScreen] = useState<Screen>("home");
  const [productDetails, setProductDetails] = useState<ProductDetailsState | null>(null);

  const [cartStoreId, setCartStoreId] = useState("");
  const [cart, setCart] = useState<CartState | null>(null);
  const [stockWatchProductIds, setStockWatchProductIds] = useState<Set<string>>(new Set());
  const [watchingImperfectSale, setWatchingImperfectSale] = useState(false);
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
  const [openReturnOnDetails, setOpenReturnOnDetails] = useState(false);
  const [myOrders, setMyOrders] = useState<NormalizedOrder[]>([]);
  const [spentSummary, setSpentSummary] = useState<{ total: number; count: number } | null>(null);

  const [pickupDate, setPickupDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  });
  const [pickupTime, setPickupTime] = useState("10:00");
  const [pickupNotes, setPickupNotes] = useState("");
  const [allowBrandSubstitution, setAllowBrandSubstitution] = useState(false);

  const [fulfillmentType, setFulfillmentType] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState(2); // OnlineCard — required for click & collect
  const [useWalletCredit, setUseWalletCredit] = useState(true);
  const [walletBalance, setWalletBalance] = useState(0);
  const [storeWalletBalances, setStoreWalletBalances] = useState<
    { storeId: string; storeName: string; balance: number }[]
  >([]);
  const [deliveryDescription, setDeliveryDescription] = useState<string | null>(null);
  const [deliveryPreference, setDeliveryPreference] = useState(1);
  const [deliveryPreferenceNote, setDeliveryPreferenceNote] = useState("");
  const [fulfillmentOptions, setFulfillmentOptions] = useState<FulfillmentOption[]>([]);
  const [fulfillmentLoadError, setFulfillmentLoadError] = useState<string | null>(null);
  const [storePickupHours, setStorePickupHours] = useState<
    NonNullable<NormalizedStore["weeklyHours"]>
  >([]);
  const [storeTodayHours, setStoreTodayHours] = useState<string | null>(null);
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
  const [profileStatus, setProfileStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [profileFullName, setProfileFullName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileEmail, setProfileEmail] = useState("");
  const [editingProfile, setEditingProfile] = useState(false);

  const [loading, setLoading] = useState(false);
  const loadingMoreRef = useRef(false);
  const [pushRegistered, setPushRegistered] = useState(false);
  const [pushSetupNeeded, setPushSetupNeeded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Success toasts were noisy; keep a no-op so call sites stay simple. Errors still use setError.
  const setNotice = (_message?: string | null) => {};
  /** One shared refresh so parallel 401s don't hammer /auth/refresh and trip rate limits. */
  const refreshInFlightRef = React.useRef<Promise<boolean> | null>(null);
  const accountProfileRef = useRef<NormalizedAccountProfile | null>(null);
  const profileLoadGenRef = useRef(0);
  accountProfileRef.current = accountProfile;

  useEffect(() => {
    async function init() {
      try {
        const token = await AsyncStorage.getItem("accessToken");
        const refresh = await AsyncStorage.getItem("refreshToken");
        const [savedStoreId, cachedCart, cachedProfile, cachedHome] = await Promise.all([
          loadCachedCartStoreId(),
          loadCachedCart(),
          loadCachedAccountProfile(),
          loadHomeFeedCache(),
        ]);
        // Drop photos cached by the build that crashed after a few minutes.
        try {
          const epochKey = "inficart.imageCacheEpoch";
          const epoch = await AsyncStorage.getItem(epochKey);
          if (epoch !== "2") {
            await ExpoImage.clearMemoryCache();
            await ExpoImage.clearDiskCache();
            await AsyncStorage.setItem(epochKey, "2");
          }
        } catch {
          // Opening the app matters more than clearing the photo cache.
        }
        accessTokenRef.current = token;
        refreshTokenRef.current = refresh;
        setAccessToken(token);
        setRefreshToken(refresh);
        if (savedStoreId) setCartStoreId(savedStoreId);
        // Restore last known cart immediately so List isn't empty while the API refresh runs.
        if (cachedCart && cachedCart.items.length > 0) {
          setCart(cachedCart);
          if (cachedCart.storeId) setCartStoreId(cachedCart.storeId);
        }
        // Show cached profile immediately so Account isn't stuck on "Loading profile".
        if (token && cachedProfile) {
          setAccountProfile(cachedProfile);
          setProfileFullName(cachedProfile.fullName);
          setProfilePhone(cachedProfile.phoneNumber ?? "");
          setProfileEmail(isPlaceholderAppleEmail(cachedProfile.email) ? "" : cachedProfile.email);
          setProfileStatus("ready");
        }
        // Paint Home instantly from disk; network refresh still runs when the screen mounts.
        if (cachedHome) {
          if (cachedHome.homeItems.length > 0) {
            setHomeItems(cachedHome.homeItems);
            setHomePage(cachedHome.homePage);
            setHomeHasMore(cachedHome.homeHasMore);
          }
          if (cachedHome.banners.length > 0) setHomeBanners(cachedHome.banners);
          if (cachedHome.categories.length > 0) setCategories(cachedHome.categories);
          if (cachedHome.dealItems.length > 0) {
            setDealItems(cachedHome.dealItems);
            setDealPage(cachedHome.dealPage);
            setDealHasMore(cachedHome.dealHasMore);
          }
          for (const url of [
            ...cachedHome.banners.map((b) => b.imageUrl),
            ...cachedHome.homeItems.map((o) => displayImageUrl(o.imageUrl, "card") ?? ""),
          ]
            .filter(Boolean)
            .slice(0, 8)) {
            void ExpoImage.prefetch(url, "memory-disk").catch(() => undefined);
          }
        }
        // Guests can browse the catalogue; sign-in is only required for account actions.
        // A Group Cart invite must stay on the join or sign-in screen.
        if (!pendingJoinTokenRef.current && !joinSignInRef.current) setScreen("home");
        void loadRecentSearches().then(setRecentSearches);
      } finally {
        setBooting(false);
      }
    }
    void init();
  }, []);

  useEffect(() => {
    const token =
      Platform.OS === "web" && typeof window !== "undefined"
        ? joinTokenFromUrl(window.location.href)
        : null;
    if (token) {
      const host = window.location.hostname;
      const onProductionWeb = host === "www.nowastemart.com" || host === "nowastemart.com";
      const mobile = /Android|iPhone|iPad|iPod/i.test(window.navigator.userAgent);
      const standalone = window.matchMedia?.("(display-mode: standalone)")?.matches;
      if (onProductionWeb && mobile && !standalone) {
        const stayKey = `inficart-stay-web-${token}`;
        try {
          if (sessionStorage.getItem(stayKey) !== "1") {
            sessionStorage.setItem(stayKey, "1");
            window.location.href = nativeGroupJoinUrl(token);
          }
        } catch {
          window.location.href = nativeGroupJoinUrl(token);
        }
      }
      void openJoinInvite(token);
    }
    void Linking.getInitialURL().then((url) => {
      const fromLink = joinTokenFromUrl(url);
      if (fromLink) void openJoinInvite(fromLink);
    });
    const sub = Linking.addEventListener("url", ({ url }) => {
      const fromLink = joinTokenFromUrl(url);
      if (!fromLink || joinSignInRef.current) return;
      // After join or Not now, a leftover history event can still carry the old invite URL.
      if (
        Platform.OS === "web" &&
        typeof window !== "undefined" &&
        consumedJoinTokenRef.current === fromLink &&
        joinTokenFromUrl(window.location.href) !== fromLink
      ) {
        return;
      }
      void openJoinInvite(fromLink);
    });
    return () => sub.remove();
    // Invite links are read once the app starts. Login later resumes the same token.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (booting || !pendingJoinToken) return;
    if (screen === "groupJoin" || screen === "group") return;
    if (screen === "login" || screen === "register" || screen === "forgot") return;
    if (joinSignInRef.current) return;
    void openJoinInvite(pendingJoinToken);
  }, [booting, pendingJoinToken, screen, accessToken]);

  useEffect(() => {
    if (screen !== "group" || !accessToken || !groupDetail?.groupId) return;
    const groupId = groupDetail.groupId;
    const timer = setInterval(() => {
      void refreshGroupQuiet(groupId);
    }, 2000);
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") void refreshGroupQuiet(groupId);
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
    // Keep the open Group Cart in sync while members add, change, or remove items.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, accessToken, groupDetail?.groupId]);

  useEffect(() => {
    if (!accessToken) return;
    void refreshSavedState();
    // Prefetch profile after home starts so /me isn't competing with the login storm.
    const profileTimer = setTimeout(() => {
      void loadProfile();
    }, 800);
    // Defer push permission so home posters aren't fighting for bandwidth right after login.
    const pushTimer = setTimeout(() => {
      void registerForPushNotifications(authedFetch)
        .then((result) => {
          if (result.token) {
            setPushRegistered(true);
            setPushSetupNeeded(false);
          } else if (result.permissionGranted && (result.reason === "fcm_missing" || result.reason === "token_failed")) {
            setPushSetupNeeded(true);
          }
        })
        .catch(() => {
          // Permission may be denied — order updates then won't reach this device as push.
        });
    }, 2500);
    return () => {
      clearTimeout(profileTimer);
      clearTimeout(pushTimer);
    };
  }, [accessToken]);

  useEffect(() => {
    if (!accessToken) {
      setPushRegistered(false);
      setPushSetupNeeded(false);
      return;
    }
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      // If the user allowed notifications in system Settings, register order push then.
      void registerForPushNotifications(authedFetch)
        .then((result) => {
          if (result.token) {
            setPushRegistered(true);
            setPushSetupNeeded(false);
          } else if (result.permissionGranted && (result.reason === "fcm_missing" || result.reason === "token_failed")) {
            setPushSetupNeeded(true);
          }
        })
        .catch(() => undefined);
    });
    return () => sub.remove();
  }, [accessToken]);

  useEffect(() => {
    if (!accessToken) return;
    if (
      screen !== "pickupVisits" &&
      screen !== "orderDetails" &&
      screen !== "scheduleConfirm" &&
      screen !== "enquiries"
    ) {
      return;
    }

    let cancelled = false;
    async function poll() {
      try {
        if (screen === "enquiries") {
          const res = await authedFetch(`/api/customer/enquiries`, { method: "GET" });
          if (!res.ok || cancelled) return;
          const body = await res.json().catch(() => []);
          setMyEnquiries((Array.isArray(body) ? body : []).map(normalizeEnquiry));
          return;
        }
        if (screen === "orderDetails" && lastOrder?.orderId) {
          const refreshed = await loadOrderAfterPayment(lastOrder);
          if (cancelled) return;
          const normalized = normalizeOrder(refreshed);
          setLastOrder(normalized);
          setMyOrders((prev) => prev.map((o) => (o.orderId === normalized.orderId ? normalized : o)));
        } else if (screen === "scheduleConfirm" && lastOrder?.orderId) {
          const refreshed = await loadOrderAfterPayment(lastOrder);
          if (cancelled) return;
          setLastOrder(normalizeOrder(refreshed));
        } else if (screen === "pickupVisits") {
          const res = await authedFetch(`/api/customer/orders`, { method: "GET" });
          if (!res.ok || cancelled) return;
          const body = await res.json().catch(() => []);
          let orders = (Array.isArray(body) ? body : []).map(normalizeOrder);
          const pendingOnline = orders.filter(
            (order) =>
              (order.paymentMethod === 2 || order.serviceFeeOnline) &&
              order.paymentRequired &&
              order.statusLabel !== "Cancelled"
          );
          for (const order of pendingOnline) {
            try {
              const confirmed = normalizeOrder(await confirmOrderPayment(authedFetch, order.orderId));
              orders = orders.map((row) => (row.orderId === confirmed.orderId ? confirmed : row));
            } catch {
              // Leave the row until the next refresh.
            }
          }
          if (cancelled) return;
          setMyOrders(orders);
        }
      } catch {
        // Polling is best-effort.
      }
    }

    void poll();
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
    void refreshSessionIfNeeded();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void refreshSessionIfNeeded();
    });
    return () => sub.remove();
  }, [accessToken]);

  useEffect(() => {
    if (!accessToken) return;

    async function handlePaymentReturn(url: string) {
      if (Platform.OS === "web" && typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        const paidOrderId = params.get("paidOrderId");
        if (paidOrderId && params.get("redirect_status") === "succeeded") {
          await syncOrderPaymentStatus(paidOrderId);
          setScreen("scheduleConfirm");
          params.delete("paidOrderId");
          params.delete("payment_intent");
          params.delete("payment_intent_client_secret");
          params.delete("redirect_status");
          const qs = params.toString();
          window.history.replaceState(
            {},
            "",
            `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`
          );
          return;
        }
      }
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
    // Returning from a product must keep the already-loaded pages/filters so
    // scroll restore lands on the same cards the shopper was looking at.
    if (skipListReloadRef.current) {
      skipListReloadRef.current = false;
      return;
    }
    categoryFilterGen.current += 1;
    categoryFilterRef.current = [];
    setUsingCategoryFilter(false);
    setCategoryFilterItems([]);
    setCategoryFilterHasMore(false);
    setCategoryFilterPage(1);
    if (screen === "home") {
      setSearch("");
      setStoreSearch("");
      setSearchSuggestions([]);
      setSelectedCategory(null);
      setSearchItems([]);
      setHomeShowAllProducts(false);
      // Posters first — largest above-the-fold paint after login.
      void loadHomeBanners();
      void loadHome(1, false);
      const deferSecondary = setTimeout(() => {
        void loadDeals(1, false);
        void loadCategories();
      }, 400);
      return () => clearTimeout(deferSecondary);
    }
    if (screen === "deals") void loadDeals(1, false);
    if (screen === "imperfectSale") {
      void loadImperfectSale(1, false);
      if (accessToken) void loadImperfectSaleWatch();
    }
    if (screen === "search" || screen === "categories") void loadCategories();
  }, [screen, accessToken]);

  useEffect(() => {
    if (!accessToken || !cartStoreId || screen !== "shoppingList") return;
    const handle = setTimeout(() => {
      void loadFulfillmentOptions(cartStoreId, {
        lat: deliveryLat,
        lng: deliveryLng,
        preserveSelection: true,
      });
    }, 350);
    return () => clearTimeout(handle);
  }, [
    accessToken,
    cartStoreId,
    screen,
    deliveryLat,
    deliveryLng,
    deliveryLine1,
    deliveryLine2,
    deliveryCity,
    deliveryPostal,
    deliveryPhone,
    profilePhone,
  ]);

  useEffect(() => {
    if (!accessToken || !cartStoreId || screen !== "shoppingList") return;
    void loadWallet(cartStoreId);
  }, [accessToken, cartStoreId, screen]);

  const checkoutCartReady = Boolean(cart?.items.length);
  const checkoutSuggestionOffers = useMemo(() => {
    const inCart = new Set((cart?.items ?? []).map((item) => item.productId));
    return checkoutSuggestions.filter((offer) => !inCart.has(offer.productId)).slice(0, 8);
  }, [cart, checkoutSuggestions]);
  useEffect(() => {
    if (screen !== "shoppingList" || checkoutGroupOrderId) {
      setCheckoutSuggestions([]);
      setCheckoutSuggestionsLoading(false);
      return;
    }
    const storeId = cart?.storeId || cartStoreId;
    if (!storeId || !checkoutCartReady) {
      setCheckoutSuggestions([]);
      setCheckoutSuggestionsLoading(false);
      return;
    }
    void loadCheckoutSuggestions(storeId);
  }, [screen, cart?.storeId, cartStoreId, checkoutGroupOrderId, checkoutCartReady]);

  useEffect(() => {
    if (!accessToken || screen !== "account") return;
    void loadProfile();
    void loadWallet();
    void loadAddresses({ autoSelectForCheckout: false });
    setAccountShowAddressForm(false);
    setEditingProfile(false);
  }, [accessToken, screen]);

  const cartRef = useRef<CartState | null>(null);
  cartRef.current = cart;
  const cartMutationSeqRef = useRef(0);
  const inFlightAddProductsRef = useRef<Set<string>>(new Set());

  const currentUserId = accountProfile?.userId || userIdFromAccessToken(accessToken);
  const shoppingGroupIdRef = useRef<string | null>(null);
  shoppingGroupIdRef.current = shoppingGroupId;
  const groupDetailRef = useRef<GroupDetail | null>(null);
  groupDetailRef.current = groupDetail;

  const cartQtyByProduct = useMemo(() => {
    const map = new Map<string, number>();
    if (shoppingGroupId && groupDetail?.groupId === shoppingGroupId) {
      for (const order of groupDetail.openOrders) {
        for (const item of order.items) {
          if (currentUserId && item.addedByUserId !== currentUserId) continue;
          const key = item.productId.trim().toLowerCase();
          map.set(key, (map.get(key) ?? 0) + item.quantity);
        }
      }
      return map;
    }
    for (const item of cart?.items ?? []) {
      const key = item.productId.trim().toLowerCase();
      map.set(key, (map.get(key) ?? 0) + item.quantity);
    }
    return map;
  }, [cart, shoppingGroupId, groupDetail, currentUserId]);

  async function saveTokens(auth: AuthResponse) {
    const nextAccess = auth.accessToken ?? auth.AccessToken ?? null;
    const nextRefresh = auth.refreshToken ?? auth.RefreshToken ?? null;
    accessTokenRef.current = nextAccess;
    refreshTokenRef.current = nextRefresh;
    setAccessToken(nextAccess);
    setRefreshToken(nextRefresh);
    if (nextAccess) await AsyncStorage.setItem("accessToken", nextAccess);
    if (nextRefresh) await AsyncStorage.setItem("refreshToken", nextRefresh);
  }

  async function clearTokens() {
    refreshInFlightRef.current = null;
    accessTokenRef.current = null;
    refreshTokenRef.current = null;
    setAccessToken(null);
    setRefreshToken(null);
    await AsyncStorage.removeItem("accessToken");
    await AsyncStorage.removeItem("refreshToken");
    await clearCartCache();
    await clearCachedAccountProfile();
    setCart(null);
    setCartStoreId("");
    setAccountProfile(null);
    setProfileStatus("idle");
    setEmail((prev) => (isPlaceholderAppleEmail(prev) ? "" : prev));
    setPassword("");
  }

  function accessTokenNeedsRefresh(token: string | null, skewMs = 60_000) {
    if (!token) return true;
    const expiresAt = accessTokenExpiresAtMs(token);
    if (expiresAt == null) return false;
    return expiresAt - Date.now() <= skewMs;
  }

  async function tryRefreshSession(): Promise<boolean> {
    if (!refreshInFlightRef.current) {
      refreshInFlightRef.current = (async () => {
        try {
          const currentRefresh =
            refreshTokenRef.current ?? (await AsyncStorage.getItem("refreshToken"));
          if (!currentRefresh) return false;
          const refreshRes = await resilientFetch(`${API}/api/auth/refresh`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ refreshToken: currentRefresh }),
          });
          if (refreshRes.status === 401 || refreshRes.status === 403) {
            await clearTokens();
            setError(null);
            setNotice("Session expired — please sign in again.");
            setScreen("login");
            return false;
          }
          // Keep the session on rate limits / network blips; next call can retry refresh.
          if (!refreshRes.ok) return false;
          await saveTokens((await refreshRes.json()) as AuthResponse);
          return Boolean(accessTokenRef.current);
        } catch {
          return false;
        } finally {
          refreshInFlightRef.current = null;
        }
      })();
    }
    return refreshInFlightRef.current;
  }

  async function refreshSessionIfNeeded() {
    const token = accessTokenRef.current ?? (await AsyncStorage.getItem("accessToken"));
    const refresh = refreshTokenRef.current ?? (await AsyncStorage.getItem("refreshToken"));
    if (!refresh) return;
    if (!accessTokenNeedsRefresh(token, 5 * 60_000)) return;
    await tryRefreshSession();
  }

  async function authedFetch(
    path: string,
    init: RequestInit = {},
    retry = true,
    timeoutMs = DEFAULT_FETCH_TIMEOUT_MS
  ): Promise<Response> {
    const incoming = (init.headers as Record<string, string>) ?? {};
    const headers: Record<string, string> = { ...incoming };
    const isFormData =
      typeof FormData !== "undefined" && init.body instanceof FormData;
    if (!isFormData && !headers["Content-Type"] && !headers["content-type"]) {
      headers["Content-Type"] = "application/json";
    }
    if (isFormData) {
      delete headers["Content-Type"];
      delete headers["content-type"];
    }
    let token = accessTokenRef.current ?? (await AsyncStorage.getItem("accessToken"));
    const currentRefresh = refreshTokenRef.current ?? (await AsyncStorage.getItem("refreshToken"));
    if (token && currentRefresh && accessTokenNeedsRefresh(token)) {
      await tryRefreshSession();
      token = accessTokenRef.current ?? (await AsyncStorage.getItem("accessToken"));
    }
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await resilientFetch(`${API}${path}`, { ...init, headers }, timeoutMs);
    if (res.status !== 401 || !retry) return res;

    const refreshAfterUnauthorized =
      refreshTokenRef.current ?? (await AsyncStorage.getItem("refreshToken"));
    if (!refreshAfterUnauthorized) {
      // Guest browse stays on catalogue screens; only clear a broken session.
      if (token) await clearTokens();
      return res;
    }

    const refreshed = await tryRefreshSession();
    if (!refreshed) return res;
    return authedFetch(path, init, false, timeoutMs);
  }

  function applyCartBody(body: unknown, fallbackStoreId?: string, fallbackStoreName?: string) {
    const itemsRaw = pick<unknown[]>(body, "items", "Items") ?? [];
    const items = itemsRaw.map(normalizeCartItem);
    const apiSubtotal = num(body, "subtotal", "Subtotal");
    const computedSubtotal = items.reduce((sum, item) => {
      const unit = item.discountedUnitPrice && item.discountedUnitPrice > 0 ? item.discountedUnitPrice : item.unitPrice;
      return sum + unit * item.quantity;
    }, 0);
    const next: CartState = {
      cartId: str(body, "cartId", "CartId"),
      storeId: str(body, "storeId", "StoreId") || fallbackStoreId || cartStoreId || "",
      storeName: str(body, "storeName", "StoreName") || fallbackStoreName || cart?.storeName || "",
      items,
      subtotal: apiSubtotal > 0 ? apiSubtotal : computedSubtotal,
    };
    cartRef.current = next;
    setCart(next);
    if (next.storeId) {
      setCartStoreId(next.storeId);
      void persistCartSnapshot(next);
    } else if (next.items.length === 0) {
      void clearCartCache();
      setCartStoreId("");
    }
    return next;
  }

  async function refreshSavedState() {
    try {
      const loadCartNow = async () => {
        if (checkoutGroupOrderIdRef.current) return;
        const storeId = (await AsyncStorage.getItem("cartStoreId")) ?? cartStoreId;
        const cartPath = storeId
          ? `/api/customer/cart?storeId=${storeId}`
          : `/api/customer/cart`;
        const seq = cartMutationSeqRef.current;
        const cartRes = await authedFetch(cartPath, { method: "GET" });
        if (cartRes.ok && seq === cartMutationSeqRef.current) {
          applyCartBody(await cartRes.json().catch(() => ({})));
        }
      };
      await Promise.all([loadStockWatches(), loadImperfectSaleWatch(), loadCartNow()]);
    } catch {
      // Non-blocking — offer cards still update after each add action.
    }
  }

  function stockWatchId(productId: string) {
    return productId.trim().toLowerCase();
  }

  async function loadStockWatches() {
    try {
      const res = await authedFetch(`/api/customer/stock-watches`, { method: "GET" });
      if (!res.ok) return;
      const body = await res.json().catch(() => ({}));
      const itemsRaw = pick<unknown[]>(body, "items", "Items") ?? [];
      const ids = new Set(
        itemsRaw.map((item) => stockWatchId(str(item, "productId", "ProductId"))).filter(Boolean)
      );
      setStockWatchProductIds(ids);
    } catch {
      // Non-blocking.
    }
  }

  async function loadImperfectSaleWatch() {
    try {
      const res = await authedFetch(`/api/customer/imperfect-sale-watch`, { method: "GET" });
      if (!res.ok) return;
      const body = await res.json().catch(() => ({}));
      setWatchingImperfectSale(Boolean(pick(body, "watching", "Watching")));
    } catch {
      // Non-blocking.
    }
  }

  async function watchImperfectSale() {
    if (!requireSignIn("get imperfect-sale alerts")) return;
    setError(null);
    setWatchingImperfectSale(true);
    try {
      const res = await authedFetch(`/api/customer/imperfect-sale-watch`, { method: "POST" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setWatchingImperfectSale(false);
        if (redirectIfSignedOut(res.status)) return;
        setError(body?.message ?? body?.title ?? `Could not set alert (${res.status})`);
        return;
      }
      setWatchingImperfectSale(Boolean(pick(body, "watching", "Watching") ?? true));
      void ensureStockWatchPush();
      setNotice("We'll notify you when imperfect-sale items are added.");
    } catch (err) {
      setWatchingImperfectSale(false);
      setError(describeCaughtError(err));
    }
  }

  async function unwatchImperfectSale() {
    const previous = watchingImperfectSale;
    setError(null);
    setWatchingImperfectSale(false);
    try {
      const res = await authedFetch(`/api/customer/imperfect-sale-watch`, { method: "DELETE" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setWatchingImperfectSale(previous);
        if (redirectIfSignedOut(res.status)) return;
        setError(body?.message ?? body?.title ?? `Could not remove alert (${res.status})`);
        return;
      }
      setWatchingImperfectSale(Boolean(pick(body, "watching", "Watching")));
    } catch (err) {
      setWatchingImperfectSale(previous);
      setError(describeCaughtError(err));
    }
  }

  async function ensureStockWatchPush() {
    const granted = await ensureNotificationPermission();
    if (!granted) {
      Alert.alert(
        "Alert saved",
        "We’ll watch this item. Allow notifications so we can ping you when it’s back in stock.",
        [
          { text: "OK", style: "cancel" },
          { text: "Open Settings", onPress: () => void openAppSettings() },
        ]
      );
      return;
    }
    const result = await registerForPushNotifications(authedFetch).catch(() => null);
    if (result?.token) {
      setPushRegistered(true);
      setPushSetupNeeded(false);
    } else if (result?.permissionGranted && (result.reason === "fcm_missing" || result.reason === "token_failed")) {
      setPushSetupNeeded(true);
    }
  }

  async function watchStock(productId: string) {
    if (!requireSignIn("get stock alerts")) return;
    const id = stockWatchId(productId);
    if (!id) {
      setError("This product link is invalid.");
      return;
    }

    // Optimistic — don't wait on push permission (that used to block / feel broken).
    setError(null);
    setStockWatchProductIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });

    try {
      const res = await authedFetch(`/api/customer/stock-watches`, {
        method: "POST",
        body: JSON.stringify({ productId: id }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStockWatchProductIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        if (redirectIfSignedOut(res.status)) return;
        setError(body?.message ?? body?.title ?? `Could not set alert (${res.status})`);
        return;
      }
      const itemsRaw = pick<unknown[]>(body, "items", "Items") ?? [];
      if (itemsRaw.length > 0) {
        setStockWatchProductIds(
          new Set(itemsRaw.map((item) => stockWatchId(str(item, "productId", "ProductId"))).filter(Boolean))
        );
      }
      void ensureStockWatchPush();
    } catch (err) {
      setStockWatchProductIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      setError(describeCaughtError(err));
    }
  }

  async function unwatchStock(productId: string) {
    const id = stockWatchId(productId);
    if (!id) return;

    const previous = stockWatchProductIds;
    setError(null);
    setStockWatchProductIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });

    try {
      const res = await authedFetch(`/api/customer/stock-watches/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStockWatchProductIds(previous);
        if (redirectIfSignedOut(res.status)) return;
        setError(body?.message ?? body?.title ?? `Could not remove alert (${res.status})`);
        return;
      }
      const itemsRaw = pick<unknown[]>(body, "items", "Items") ?? [];
      setStockWatchProductIds(
        new Set(itemsRaw.map((item) => stockWatchId(str(item, "productId", "ProductId"))).filter(Boolean))
      );
    } catch (err) {
      setStockWatchProductIds(previous);
      setError(describeCaughtError(err));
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
    if (!requireSignIn("enquire about a product")) return;
    if (!productDetails) return;
    const preferred =
      (selectedProductStoreId
        ? productDetails.offers.find((o) => o.storeId === selectedProductStoreId)
        : undefined) ??
      productDetails.offers.find((o) => o.availableQuantity > 0) ??
      productDetails.offers[0];
    setEnquiryProduct({
      productId: productDetails.productId,
      productName: productDetails.productName,
      category: productDetails.category,
      barcode: productDetails.barcode,
      sku: productDetails.sku,
      storeId: preferred?.storeId,
      storeName: preferred?.storeName,
    });
    setEnquirySubject(`About ${productDetails.productName}`);
    setEnquiryMessage("");
    await loadEnquiriesScreen(preferred?.storeId, true);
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
      setNotice("Inquiry sent — the store will reply here.");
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

  async function followUpEnquiry(enquiryId: string, message: string) {
    if (!enquiryId || !message.trim()) {
      setError("Type a reply message.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(`/api/customer/enquiries/${enquiryId}/follow-up`, {
        method: "POST",
        body: JSON.stringify({ message: message.trim() }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.message ?? body?.title ?? `Could not send reply (${res.status})`);
        return;
      }
      setNotice("Reply sent to the store.");
      const listRes = await authedFetch(`/api/customer/enquiries`, { method: "GET" });
      if (listRes.ok) {
        const list = await listRes.json().catch(() => []);
        setMyEnquiries((Array.isArray(list) ? list : []).map(normalizeEnquiry));
      } else {
        setMyEnquiries((prev) =>
          prev.map((item) => (item.enquiryId === enquiryId ? normalizeEnquiry(body) : item))
        );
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
      joinSignInRef.current = false;
      setScreen("home");
      setNotice("Welcome back.");
      void refreshSavedState();
    } catch (err) {
      setError(describeCaughtError(err));
    } finally {
      setLoading(false);
    }
  }

  const loginWithGoogle = useCallback(async (idToken: string) => {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await resilientFetch(`${API}/api/auth/google`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.title ?? body?.message ?? describeHttpError(res.status, `Google sign-in failed (${res.status})`));
        return;
      }
      await saveTokens(body);
      joinSignInRef.current = false;
      setScreen("home");
      setNotice("Signed in with Google.");
      void refreshSavedState();
    } catch (err) {
      setError(describeCaughtError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const loginWithApple = useCallback(async (identityToken: string, fullName?: string | null, email?: string | null) => {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await resilientFetch(`${API}/api/auth/apple`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identityToken,
          ...(fullName ? { fullName } : {}),
          ...(email ? { email } : {}),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.title ?? body?.message ?? describeHttpError(res.status, `Apple sign-in failed (${res.status})`));
        return;
      }
      await saveTokens(body);
      joinSignInRef.current = false;
      setScreen("home");
      setNotice("Signed in with Apple.");
      void refreshSavedState();
    } catch (err) {
      setError(describeCaughtError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  function requireSignIn(actionLabel = "continue"): boolean {
    if (accessToken) return true;
    if (Platform.OS === "web") {
      setError(null);
      setScreen("login");
      return false;
    }
    Alert.alert("Sign in required", `Sign in to ${actionLabel}. You can browse products without an account.`, [
      { text: "Not now", style: "cancel" },
      { text: "Sign in", onPress: () => setScreen("login") },
    ]);
    return false;
  }

  function redirectIfSignedOut(status: number): boolean {
    if (status !== 401) return false;
    // A 401 after a temporary refresh failure should not kick a still-valid session to login.
    if (accessTokenRef.current || refreshTokenRef.current) return false;
    setError(null);
    setScreen("login");
    return true;
  }

  function groupRequestError(status: number, fallback: string): string {
    if (status === 404) return "Group Cart is not available on the server yet.";
    return fallback;
  }

  async function requestRegistrationOtp() {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      if (!registrationAddPassword && !fullName.trim()) {
        setError("Enter your full name.");
        return;
      }
      if (!email.trim()) {
        setError("Enter your email.");
        return;
      }
      if (password.length < 8) {
        setError("Password must be at least 8 characters and include upper, lower, and a number.");
        return;
      }
      const res = await resilientFetch(`${API}/api/auth/register/request-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.message ?? body?.title ?? `Could not send verification code (${res.status})`);
        return;
      }
      setRegistrationOtp("");
      setRegistrationOtpSent(true);
      setRegistrationAddPassword(body?.status === "AddPassword");
      setRegistrationLinkProvider(typeof body?.provider === "string" && body.provider ? body.provider : "Google");
      setNotice(body?.message ?? "We sent a verification code to your email.");
    } catch (err) {
      setError(describeCaughtError(err));
    } finally {
      setLoading(false);
    }
  }

  async function register() {
    if (!registrationOtpSent) {
      await requestRegistrationOtp();
      return;
    }

    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      if (!registrationAddPassword && !fullName.trim()) {
        setError("Enter your full name.");
        return;
      }
      if (password.length < 8) {
        setError("Password must be at least 8 characters and include upper, lower, and a number.");
        return;
      }
      if (!/^\d{6}$/.test(registrationOtp.trim())) {
        setError("Enter the 6-digit verification code from your email.");
        return;
      }
      const res = await resilientFetch(`${API}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
          fullName: registrationAddPassword ? "" : fullName.trim(),
          phoneNumber: registrationAddPassword ? null : phoneNumber.trim() || null,
          otp: registrationOtp.trim(),
          role: "Customer",
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.message ?? body?.title ?? `Sign up failed (${res.status})`);
        return;
      }
      const addedPassword = registrationAddPassword;
      await saveTokens(body as AuthResponse);
      setPassword("");
      setRegistrationOtp("");
      setRegistrationOtpSent(false);
      setRegistrationAddPassword(false);
      joinSignInRef.current = false;
      setScreen("home");
      setNotice(
        addedPassword
          ? `Password added to your account. You can now sign in with email and password, or keep using ${registrationLinkProvider}.`
          : "Account created. Welcome to Inficart."
      );
      void refreshSavedState();
    } catch (err) {
      setError(describeCaughtError(err));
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

  function parseCustomerBanners(body: unknown): PromoBannerItem[] {
    const rows = Array.isArray(body) ? body : [];
    return rows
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
      .filter((b: PromoBannerItem) => Boolean(b.bannerId && b.imageUrl));
  }

  async function loadHomeBanners() {
    const quiet = homeBanners.length > 0;
    if (!quiet) setBannersLoading(true);
    try {
      const res = await authedFetch(`/api/customer/banners`, { method: "GET" });
      if (!res.ok) return;
      const body = await res.json().catch(() => []);
      const parsed = parseCustomerBanners(body);
      setHomeBanners(parsed);
      void saveHomeFeedCache({ banners: parsed });
      // Prefetch poster bytes immediately so the carousel doesn't wait cold.
      for (const url of parsed.map((b) => b.imageUrl).filter(Boolean).slice(0, 3)) {
        void ExpoImage.prefetch(url, "memory-disk").catch(() => undefined);
      }
    } catch {
      /* non-blocking */
    } finally {
      setBannersLoading(false);
    }
  }

  async function loadHome(page = 1, append = false) {
    const quiet = !append && page === 1 && homeItems.length > 0;
    if (!append && !quiet) setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(`/api/customer/home?page=${page}&pageSize=${PAGE_SIZE}`, { method: "GET" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (!quiet) setError(`Home load failed (${res.status})`);
        return;
      }
      const parsed = parsePagedOffers(body, append ? homeItems : []);
      setHomeItems(parsed.items);
      setHomePage(parsed.page || page);
      setHomeHasMore(parsed.hasNext);
      if (!append) {
        void saveHomeFeedCache({
          homeItems: parsed.items,
          homePage: parsed.page || page,
          homeHasMore: parsed.hasNext,
        });
        const urls = parsed.items
          .map((o) => displayImageUrl(o.imageUrl, "card"))
          .filter((u): u is string => Boolean(u))
          .slice(0, 6);
        for (const url of urls) {
          void ExpoImage.prefetch(url, "memory-disk").catch(() => undefined);
        }
      }
    } finally {
      if (!append) setLoading(false);
    }
  }

  async function loadDeals(page = 1, append = false) {
    const quiet = !append && page === 1 && dealItems.length > 0;
    if (!append && !quiet) setDealsLoading(true);
    try {
      const res = await authedFetch(`/api/customer/deals?page=${page}&pageSize=${PAGE_SIZE}`, { method: "GET" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return;
      const parsed = parsePagedOffers(body, append ? dealItems : []);
      setDealItems(parsed.items);
      setDealPage(parsed.page || page);
      setDealHasMore(parsed.hasNext);
      if (!append) {
        void saveHomeFeedCache({
          dealItems: parsed.items,
          dealPage: parsed.page || page,
          dealHasMore: parsed.hasNext,
        });
      }
    } catch {
      /* non-blocking */
    } finally {
      if (!append) setDealsLoading(false);
    }
  }

  async function openStoreCatalog(storeId: string, storeName: string, productIds: string[] = []) {
    setStoreCatalogStoreId(storeId);
    setStoreCatalogStoreName(storeName || "Store");
    setStoreCatalogProductIds(productIds);
    setStoreCatalogLinkedOnly(productIds.length > 0);
    setStoreCatalogItems([]);
    setStoreCatalogQuery("");
    setStoreSelectedCategory(null);
    setScreen("storeCatalog");
    await loadStoreCatalog(storeId, productIds, 1, false, "", null);
  }

  async function loadStoreCatalog(
    storeId: string,
    productIds: string[],
    page = 1,
    append = false,
    query = storeCatalogQuery,
    category: string | null = storeSelectedCategory
  ) {
    if (!append) setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });
      const q = String(query ?? "").trim();
      if (q) params.set("q", q);
      const cat = String(category ?? "").trim();
      if (cat) params.set("category", cat);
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
      if (!append) setLoading(false);
    }
  }

  async function fetchStoreProductOffers(storeId: string, extra: Record<string, string | string[]>) {
    const params = new URLSearchParams({
      page: "1",
      pageSize: String(extra.pageSize ?? PAGE_SIZE),
    });
    const category = typeof extra.category === "string" ? extra.category.trim() : "";
    if (category) params.set("category", category);
    const productIds = Array.isArray(extra.productIds) ? extra.productIds : [];
    for (const id of productIds) params.append("productIds", id);
    const res = await authedFetch(`/api/customer/stores/${storeId}/products?${params.toString()}`, { method: "GET" });
    if (!res.ok) return [];
    const body = await res.json().catch(() => ({}));
    return parsePagedOffers(body, []).items;
  }

  function pickCheckoutSuggestions(catalog: NormalizedOffer[], related: NormalizedOffer[]): CatalogCardOffer[] {
    const groupedCatalog = groupCatalogOffers(catalog);
    const groupedRelated = groupCatalogOffers(related);
    const seen = new Set<string>();
    const picked: CatalogCardOffer[] = [];
    const take = (list: CatalogCardOffer[], matches?: (offer: CatalogCardOffer) => boolean) => {
      for (const offer of list) {
        if (picked.length >= 16) return;
        if (offer.availableQuantity <= 0) continue;
        if (seen.has(offer.productId)) continue;
        if (matches && !matches(offer)) continue;
        seen.add(offer.productId);
        picked.push(offer);
      }
    };
    take(groupedCatalog, (offer) => offer.discountPercent > 0);
    take(groupedRelated);
    take(groupedCatalog);
    return picked;
  }

  async function loadCheckoutSuggestions(storeId: string) {
    const gen = ++checkoutSuggestionsGen.current;
    setCheckoutSuggestions([]);
    setCheckoutSuggestionsLoading(true);
    try {
      const cartItems = cartRef.current?.items ?? [];
      const cartProductIds = new Set(cartItems.map((item) => item.productId).filter(Boolean));
      const catalogPromise = fetchStoreProductOffers(storeId, { pageSize: "24" });
      const cartProductsPromise =
        cartProductIds.size > 0
          ? fetchStoreProductOffers(storeId, { productIds: [...cartProductIds], pageSize: "24" })
          : Promise.resolve([] as NormalizedOffer[]);
      const [catalog, cartProducts] = await Promise.all([catalogPromise, cartProductsPromise]);
      if (gen !== checkoutSuggestionsGen.current) return;

      const categories = [
        ...new Set(
          cartProducts
            .map((offer) => offer.category.trim())
            .filter((category) => category.length > 0)
        ),
      ].slice(0, 2);
      const relatedPages = await Promise.all(
        categories.map((category) => fetchStoreProductOffers(storeId, { category, pageSize: "12" }))
      );
      if (gen !== checkoutSuggestionsGen.current) return;

      const related = relatedPages.flat();
      setCheckoutSuggestions(pickCheckoutSuggestions([...catalog, ...related], related));
    } catch {
      if (gen === checkoutSuggestionsGen.current) setCheckoutSuggestions([]);
    } finally {
      if (gen === checkoutSuggestionsGen.current) setCheckoutSuggestionsLoading(false);
    }
  }

  function submitStoreCatalogSearch(term?: string) {
    const next = typeof term === "string" ? term : storeCatalogQuery;
    setStoreCatalogQuery(next);
    setSearchSuggestions([]);
    if (!storeCatalogStoreId) return;
    void loadStoreCatalog(storeCatalogStoreId, storeCatalogProductIds, 1, false, next, storeSelectedCategory);
  }

  function browseStoreCategory(name: string) {
    const next = storeSelectedCategory === name ? null : name;
    setStoreSelectedCategory(next);
    const storeId = storeCatalogStoreId || selectedStore?.storeId || "";
    if (!storeId) return;
    void loadStoreCatalog(storeId, storeCatalogProductIds, 1, false, storeCatalogQuery, next);
  }

  function clearStoreCategory() {
    setStoreSelectedCategory(null);
    const storeId = storeCatalogStoreId || selectedStore?.storeId || "";
    if (!storeId) return;
    void loadStoreCatalog(storeId, storeCatalogProductIds, 1, false, storeCatalogQuery, null);
  }

  async function loadStoreBanners(storeId: string) {
    const gen = ++storeBannersGen.current;
    setStoreBanners([]);
    try {
      const res = await authedFetch(`/api/customer/stores/${storeId}/banners`, { method: "GET" });
      if (gen !== storeBannersGen.current) return;
      if (!res.ok) return;
      const body = await res.json().catch(() => []);
      if (gen !== storeBannersGen.current) return;
      const parsed = parseCustomerBanners(body).filter((banner) => banner.storeId === storeId);
      setStoreBanners(parsed);
      for (const url of parsed.map((b) => b.imageUrl).filter(Boolean).slice(0, 3)) {
        void ExpoImage.prefetch(url, "memory-disk").catch(() => undefined);
      }
    } catch {
      /* non-blocking */
    }
  }

  function onBannerPress(banner: PromoBannerItem) {
    const ids = (banner.productIds ?? []).map((id) => String(id).trim()).filter(Boolean);
    if (ids.length === 1) {
      void openBannerLinkedProduct(banner, ids[0]);
      return;
    }
    if (ids.length > 1) {
      void openStoreCatalog(banner.storeId, banner.storeName, ids);
      return;
    }
    // No products linked — open the full store page (Products / Deals / Details).
    void openStoreDetails(banner.storeId);
  }

  function onStoreBannerPress(banner: PromoBannerItem) {
    const ids = (banner.productIds ?? []).map((id) => String(id).trim()).filter(Boolean);
    if (ids.length === 1) {
      void openBannerLinkedProduct(banner, ids[0]);
      return;
    }
    if (ids.length > 1) {
      void openStoreCatalog(banner.storeId, banner.storeName, ids);
    }
  }

  async function openBannerLinkedProduct(banner: PromoBannerItem, productId: string) {
    const opened = await loadProduct(productId, banner.storeId);
    if (opened) return;
    // Linked product may be inactive/merged — still take the customer to that store.
    setError(null);
    void openStoreDetails(banner.storeId);
  }

  async function loadImperfectSale(page = 1, append = false) {
    if (!append) setLoading(true);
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
      if (!append) setLoading(false);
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
      void saveHomeFeedCache({ categories: rows });
    } catch {
      // Non-blocking.
    }
  }

  async function runSearch(page = 1, append = false, term = search, category = selectedCategory) {
    if (!term.trim() && !category) {
      return;
    }
    if (!append) setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });
      if (term.trim()) params.set("q", term.trim());
      if (category) params.set("category", category);
      // Short queries can be slower on cold DB; give search a bit more room than default fetches.
      const res = await authedFetch(`/api/customer/search?${params}`, { method: "GET" }, true, 35000);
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
        if (term.trim() && !category) {
          const scanned = /^\d{8,14}$/.test(term.trim());
          const remembered = scanned
            ? toCustomerProductName(parsed.items[0]?.productName ?? "")
            : term.trim();
          if (remembered.trim()) void pushRecentSearch(remembered).then(setRecentSearches);
        }
        const urls = parsed.items
          .map((o) => displayImageUrl(o.imageUrl, "card"))
          .filter((u): u is string => Boolean(u))
          .slice(0, 6);
        for (const url of urls) {
          void ExpoImage.prefetch(url, "memory-disk").catch(() => undefined);
        }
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
      if (!append) setLoading(false);
    }
  }

  async function browseCategory(category: string) {
    const next = selectedCategory === category ? null : category;
    setSearchMode("products");
    setSelectedCategory(next);
    setScreen("search", { forcePush: true });
    if (next) {
      setSearch("");
      await runSearch(1, false, "", next);
    } else {
      setSearchItems([]);
      setNotice(null);
    }
  }

  function openCategory(name: string) {
    setSearchMode("products");
    setSearch("");
    setSearchSuggestions([]);
    setNotice(null);
    setError(null);
    setSelectedCategory(name);
    setSearchItems([]);
    setLoading(true);
    setScreen("search", { forcePush: true });
    void runSearch(1, false, "", name);
  }

  function seedStoreSuggestions(stores: NormalizedStore[]) {
    setSearchSuggestions(
      stores.slice(0, 8).map((s) => ({
        id: s.storeId,
        label: s.name,
        subtitle: [s.city, formatFixed(s.distanceKm, 1) ? `${formatFixed(s.distanceKm, 1)} km` : null]
          .filter(Boolean)
          .join(" · ") || undefined,
        kind: "store" as const,
      }))
    );
  }

  async function loadNearbyStores(opts?: { quiet?: boolean; seedSuggestions?: boolean }) {
    const quiet = opts?.quiet ?? false;
    const seedSuggestions = opts?.seedSuggestions ?? false;
    if (!quiet) {
      setLoading(true);
      setError(null);
    }
    try {
      // Indoors GPS is often ±300–1000 m — don't reject the fix for nearby store discovery.
      const fix = await getLocationFix({ highAccuracy: false, maxAccuracyMeters: null });
      if (!fix.ok) {
        if (!quiet && (fix.reason === "permission_denied" || fix.reason === "services_disabled")) {
          if (Platform.OS === "web") setError(fix.message);
          else {
            Alert.alert("Location needed", fix.message, [
              { text: "Not now", style: "cancel" },
              { text: "Open Settings", onPress: () => void openAppSettings() },
            ]);
          }
        } else if (!quiet && fix.reason) {
          setError(fix.message);
        }
        // Fall back to the full store list so the shopper is never stuck.
        const allRes = await authedFetch(`/api/customer/stores?q=`, { method: "GET" });
        if (allRes.ok) {
          const allBody = await allRes.json().catch(() => []);
          const stores = (Array.isArray(allBody) ? allBody : []).map(normalizeStore);
          setNearbyStores(stores);
          if (seedSuggestions) seedStoreSuggestions(stores);
        }
        return;
      }
      const { latitude, longitude } = fix;
      const res = await authedFetch(
        `/api/customer/nearby-stores?latitude=${latitude}&longitude=${longitude}&radiusKm=40`,
        { method: "GET" }
      );
      const body = await res.json().catch(() => []);
      if (!res.ok) {
        if (!quiet) setError(describeHttpError(res.status, `Could not load stores (${res.status})`));
        return;
      }
      let stores = (Array.isArray(body) ? body : []).map(normalizeStore);
      if (stores.length === 0) {
        const allRes = await authedFetch(`/api/customer/stores?q=`, { method: "GET" });
        if (allRes.ok) {
          const allBody = await allRes.json().catch(() => []);
          stores = (Array.isArray(allBody) ? allBody : []).map(normalizeStore);
        }
        if (stores.length === 0 && !quiet) {
          setError("No stores found yet. Search by suburb or store name.");
        }
      }
      setNearbyStores(stores);
      if (seedSuggestions) seedStoreSuggestions(stores);
    } catch (err) {
      if (!quiet) setError(describeCaughtError(err));
    } finally {
      if (!quiet) setLoading(false);
    }
  }

  async function searchStores(query?: string) {
    setLoading(true);
    setError(null);
    setSearchSuggestions([]);
    try {
      const q = (query ?? storeSearch).trim();
      const res = await authedFetch(`/api/customer/stores?q=${encodeURIComponent(q)}`, { method: "GET" });
      const body = await res.json().catch(() => []);
      if (!res.ok) {
        setError(describeHttpError(res.status, `Store search failed (${res.status})`));
        return;
      }
      const stores = (Array.isArray(body) ? body : []).map(normalizeStore);
      setStoreSearchResults(stores);
      setNotice(
        q
          ? `${stores.length} supermarket${stores.length === 1 ? "" : "s"} matching “${q}”`
          : `${stores.length} supermarket${stores.length === 1 ? "" : "s"} found`
      );
    } catch (err) {
      setError(describeCaughtError(err));
    } finally {
      setLoading(false);
    }
  }

  const fetchSuggestions = useCallback(
    async (term: string, mode: CatalogSearchMode, storeId?: string) => {
      const q = term.trim();
      if (q.length < 1) {
        setSearchSuggestions([]);
        return;
      }
      const seq = ++suggestSeq.current;
      try {
        const params = new URLSearchParams({
          q,
          mode,
          limit: "8",
        });
        if (storeId) params.set("storeId", storeId);
        const res = await authedFetch(`/api/customer/suggest?${params}`, { method: "GET" });
        const body = await res.json().catch(() => ({}));
        if (!res.ok || seq !== suggestSeq.current) return;
        const liveQuery = storeId
          ? storeCatalogQueryRef.current
          : mode === "stores"
            ? storeSearchRef.current
            : searchRef.current;
        if (liveQuery.trim() !== q) return;

        const products = Array.isArray(body.products)
          ? body.products
          : Array.isArray(body.Products)
            ? body.Products
            : [];
        const stores = Array.isArray(body.stores)
          ? body.stores
          : Array.isArray(body.Stores)
            ? body.Stores
            : [];

        const next: SearchSuggestion[] =
          mode === "stores"
            ? stores.map((s: Record<string, unknown>) => ({
                id: String(s.storeId ?? s.StoreId ?? ""),
                label: String(s.name ?? s.Name ?? "Store"),
                subtitle: (s.city ?? s.City) ? String(s.city ?? s.City) : undefined,
                kind: "store" as const,
              }))
            : products.map((p: Record<string, unknown>) => {
                const storeName = String(p.storeName ?? p.StoreName ?? "");
                const category = String(p.category ?? p.Category ?? "");
                return {
                  id: String(p.productId ?? p.ProductId ?? ""),
                  label: String(p.name ?? p.Name ?? "Product"),
                  subtitle: [storeName, category].filter(Boolean).join(" · ") || undefined,
                  kind: "product" as const,
                  storeId: String(p.storeId ?? p.StoreId ?? "") || undefined,
                };
              });

        setSearchSuggestions(next.filter((s) => s.id));
      } catch {
        if (seq === suggestSeq.current) setSearchSuggestions([]);
      }
    },
    // authedFetch closes over tokens; keep debounce simple
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [accessToken]
  );

  useEffect(() => {
    if (screen === "search") {
      const term = searchMode === "stores" ? storeSearch : search;
      if (term.trim().length < 1) {
        suggestSeq.current += 1;
        if (searchMode === "stores") {
          if (nearbyStores.length > 0) {
            seedStoreSuggestions(nearbyStores);
            return;
          }
          setSearchSuggestions([]);
          void loadNearbyStores({ quiet: true, seedSuggestions: true });
        } else {
          setSearchSuggestions([]);
        }
        return;
      }
      const t = setTimeout(() => {
        void fetchSuggestions(term, searchMode);
      }, 250);
      return () => clearTimeout(t);
    }
    if (screen === "storeDetails") {
      const term = storeCatalogQuery;
      if (term.trim().length < 1 || !selectedStore?.storeId) {
        suggestSeq.current += 1;
        setSearchSuggestions([]);
        return;
      }
      const t = setTimeout(() => {
        void fetchSuggestions(term, "products", selectedStore.storeId);
      }, 250);
      return () => clearTimeout(t);
    }
    suggestSeq.current += 1;
    setSearchSuggestions([]);
    // nearbyStores: re-seed empty store-search suggestions once stores load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, storeSearch, searchMode, screen, storeCatalogQuery, selectedStore?.storeId, nearbyStores, fetchSuggestions]);

  function onSelectSuggestion(item: SearchSuggestion) {
    setSearchSuggestions([]);
    if (item.kind === "store") {
      setSearchMode("stores");
      setStoreSearch(item.label);
      void openStoreDetails(item.id);
      return;
    }
    setSearchMode("products");
    setSearch(item.label);
    setSelectedCategory(null);
    void loadProduct(item.id, item.storeId);
  }

  function onSelectStoreSuggestion(item: SearchSuggestion) {
    setSearchSuggestions([]);
    if (item.kind !== "product") return;
    setStoreCatalogQuery(item.label);
    void submitStoreCatalogSearch(item.label);
  }

  async function openStoreDetails(storeId: string) {
    setError(null);
    setStoreTab("products");
    setStoreCatalogProductIds([]);
    setStoreCatalogLinkedOnly(false);
    setStoreCatalogItems([]);
    setStoreCatalogQuery("");
    setStoreSelectedCategory(null);
    setStoreCatalogStoreId(storeId);
    // Show the store shell immediately (poster / store taps used to wait on the API).
    if (!selectedStore || selectedStore.storeId !== storeId) {
      setSelectedStore({
        storeId,
        name: storeCatalogStoreName || "Store",
      });
    }
    setScreen("storeDetails");
    setLoading(true);
    void loadStoreBanners(storeId);
    try {
      const res = await authedFetch(`/api/customer/stores/${storeId}`, { method: "GET" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(`Could not load store (${res.status})`);
        return;
      }
      const store = normalizeStore(body);
      setSelectedStore(store);
      setStoreCatalogStoreId(store.storeId);
      setStoreCatalogStoreName(store.name || "Store");
      await loadStoreCatalog(store.storeId, [], 1, false, "", null);
    } finally {
      setLoading(false);
    }
  }

  async function loadProduct(productId: string, storeId?: string): Promise<boolean> {
    if (!productId) {
      setError("This product link is invalid.");
      return false;
    }
    setError(null);
    setSelectedProductId(productId);
    setSelectedProductStoreId(storeId ?? "");
    // Prefer an already-visible feed card so poster/product taps open instantly.
    const seed =
      [
        ...homeItems,
        ...dealItems,
        ...imperfectSaleItems,
        ...searchItems,
        ...storeCatalogItems,
        ...(productDetails?.offers ?? []),
      ].find(
        (o) =>
          o.productId === productId && (!storeId || o.storeId === storeId)
      ) ?? null;
    if (seed) {
      setProductDetails({
        productId: seed.productId,
        productName: seed.productName,
        category: "",
        unitPrice: seed.originalPrice,
        imageUrl: seed.imageUrl,
        barcode: seed.barcode,
        sku: seed.sku,
        offers: [seed],
      });
      if (seed.storeId) {
        setSelectedProductStoreId(seed.storeId);
        setStoreCatalogStoreId(seed.storeId);
        if (seed.storeName) setStoreCatalogStoreName(seed.storeName);
      }
    } else {
      setProductDetails(null);
    }
    if (screen !== "product") setProductReturnScreen(screen);
    setScreen("product");
    setLoading(true);
    try {
      const res = await authedFetch(`/api/customer/products/${encodeURIComponent(productId)}`, { method: "GET" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (!seed) setProductDetails(null);
        setError(
          res.status === 404
            ? "This product is no longer available."
            : describeHttpError(res.status, `Product load failed (${res.status})`)
        );
        return Boolean(seed);
      }
      const offersRaw = pick<unknown[]>(body, "offers", "Offers") ?? [];
      const offers = offersRaw.map(normalizeOffer);
      const resolvedProductId = str(body, "productId", "ProductId") || productId;
      const preferredStoreId =
        storeId && offers.some((o) => o.storeId === storeId)
          ? storeId
          : offers[0]?.storeId || storeId || "";
      setSelectedProductId(resolvedProductId);
      setSelectedProductStoreId(preferredStoreId);
      if (preferredStoreId) {
        setStoreCatalogStoreId(preferredStoreId);
        const storeName =
          offers.find((o) => o.storeId === preferredStoreId)?.storeName || storeCatalogStoreName;
        if (storeName) setStoreCatalogStoreName(storeName);
      }
      setProductDetails({
        productId: resolvedProductId,
        productName: str(body, "productName", "ProductName", "name", "Name"),
        description: str(body, "description", "Description") || undefined,
        category: str(body, "category", "Category"),
        unitPrice: num(body, "unitPrice", "UnitPrice"),
        imageUrl: str(body, "imageUrl", "ImageUrl") || undefined,
        barcode: str(body, "barcode", "Barcode") || undefined,
        sku: str(body, "sku", "Sku") || undefined,
        nutritionSummary: str(body, "nutritionSummary", "NutritionSummary") || undefined,
        offers,
      });
      return true;
    } catch (err) {
      reportCrash(err, { screen: "product" });
      setError(describeCaughtError(err));
      return Boolean(seed);
    } finally {
      setLoading(false);
    }
  }

  function markProductUnavailableLocally(productId: string) {
    const id = stockWatchId(productId);
    if (!id) return;
    const zeroQty = (items: NormalizedOffer[]) =>
      items.map((o) => (stockWatchId(o.productId) === id ? { ...o, availableQuantity: 0 } : o));
    setHomeItems(zeroQty);
    setDealItems(zeroQty);
    setImperfectSaleItems(zeroQty);
    setSearchItems(zeroQty);
    setStoreCatalogItems(zeroQty);
    setProductDetails((prev) =>
      prev && stockWatchId(prev.productId) === id
        ? {
            ...prev,
            offers: prev.offers.map((o) => ({ ...o, availableQuantity: 0 })),
          }
        : prev
    );
  }

  async function addToCart(productId: string, quantity = 1, storeId?: string, storeName?: string) {
    if (!requireSignIn("add items to your cart")) return;
    const productKey = stockWatchId(productId);
    if (inFlightAddProductsRef.current.has(productKey)) return;

    const matchingDetailOffers =
      productDetails && stockWatchId(productDetails.productId) === productKey
        ? productDetails.offers.filter((o) => !storeId || o.storeId === storeId)
        : [];
    const matchingListOffers = [
      ...homeItems,
      ...dealItems,
      ...imperfectSaleItems,
      ...searchItems,
      ...storeCatalogItems,
      ...checkoutSuggestions,
    ].filter((o) => stockWatchId(o.productId) === productKey && (!storeId || o.storeId === storeId));
    const knownOffers = matchingDetailOffers.length > 0 ? matchingDetailOffers : matchingListOffers;
    const knownQty =
      knownOffers.length > 0
        ? knownOffers.reduce((sum, o) => sum + Math.max(0, o.availableQuantity), 0)
        : null;

    // Only block locally when we actually have a loaded offer record saying 0 left;
    // never treat a missing/unloaded local list entry as out of stock.
    if (knownQty !== null && knownQty <= 0) {
      markProductUnavailableLocally(productId);
      Alert.alert("Out of stock", "This item is unavailable. Want an alert when it’s back?", [
        { text: "Not now", style: "cancel" },
        { text: "Notify me", onPress: () => void watchStock(productId) },
      ]);
      return;
    }

    if (shoppingGroupId) {
      inFlightAddProductsRef.current.add(productKey);
      try {
        let latest = groupDetailRef.current;
        if (!latest || latest.groupId !== shoppingGroupId) {
          const refresh = await authedFetch(`/api/customer/groups/${shoppingGroupId}`, { method: "GET" });
          const refreshBody = await refresh.json().catch(() => ({}));
          if (redirectIfSignedOut(refresh.status)) return;
          if (refresh.ok) {
            latest = normalizeGroupDetail(refreshBody);
            setGroupDetail(latest);
          }
        }
        const others = othersWhoAddedProduct(latest, productId, currentUserId);
        if (others.length > 0) {
          const who = others
            .map((entry) => `${entry.firstName} (${entry.quantity})`)
            .join(", ");
          const productLabel =
            knownOffers[0]?.productName || productDetails?.productName || "This product";
          const confirmed = await confirmAction(
            "Already in the Group Cart",
            `${productLabel} was already added by ${who}. Add it anyway?`,
            "Add anyway",
            "Don't add"
          );
          if (!confirmed) return;
        }
        const res = await authedFetch(`/api/customer/groups/${shoppingGroupId}/items`, {
          method: "POST",
          body: JSON.stringify({ productId, quantity }),
        });
        const body = await res.json().catch(() => ({}));
        if (redirectIfSignedOut(res.status)) return;
        if (!res.ok) throw new Error(String(body?.message ?? groupRequestError(res.status, `Could not add to the Group Cart (${res.status})`)));
        const detail = normalizeGroupDetail(body);
        setGroupDetail(detail);
        setNotice(detail.addedNotice || "Added to the Group Cart.");
      } catch (err) {
        setError(describeCaughtError(err));
      } finally {
        inFlightAddProductsRef.current.delete(productKey);
      }
      return;
    }

    const currentCart = cartRef.current;
    const hasCartItems = Boolean(currentCart && currentCart.items.length > 0);
    const switchingStore =
      hasCartItems && Boolean(cartStoreId) && Boolean(storeId) && cartStoreId !== storeId;

    if (switchingStore) {
      const fromName = currentCart?.storeName?.trim() || "your current store";
      const toName = storeName?.trim() || "this store";
      const confirmed = await confirmAction(
        "Different store",
        `Your list has items from ${fromName}. You can only checkout one store at a time.\n\nSwitch to ${toName}? Your list for ${fromName} stays saved.\n\n${APP_ONLY_OFFERS_NOTICE}`,
        "Switch store",
        "Cancel"
      );
      if (!confirmed) return;
    }

    if (inFlightAddProductsRef.current.has(productKey)) return;
    inFlightAddProductsRef.current.add(productKey);
    const seq = ++cartMutationSeqRef.current;

    setError(null);

    // Optimistic UI — show qty immediately; reconcile when the API returns.
    const snapshot = cartRef.current;
    const offer =
      [...homeItems, ...dealItems, ...imperfectSaleItems, ...searchItems, ...storeCatalogItems, ...checkoutSuggestions].find(
        (o) => stockWatchId(o.productId) === productKey && (!storeId || o.storeId === storeId)
      ) ??
      (productDetails && stockWatchId(productDetails.productId) === productKey
        ? productDetails.offers.find((o) => !storeId || o.storeId === storeId)
        : undefined);
    const targetStoreId = storeId || cartStoreId || offer?.storeId || "";
    const targetStoreName = storeName || snapshot?.storeName || offer?.storeName || "";
    const prevItems =
      snapshot && snapshot.storeId && targetStoreId && snapshot.storeId !== targetStoreId
        ? []
        : [...(snapshot?.items ?? [])];
    const existingIdx = prevItems.findIndex((i) => stockWatchId(i.productId) === productKey);
    const nextItems = [...prevItems];
    if (existingIdx >= 0) {
      const cur = nextItems[existingIdx];
      nextItems[existingIdx] = { ...cur, quantity: cur.quantity + quantity };
    } else {
      nextItems.push({
        productId,
        productName: offer?.productName || productDetails?.productName || "Product",
        barcode: offer?.barcode || productDetails?.barcode,
        sku: offer?.sku || productDetails?.sku,
        unitPrice: offer?.originalPrice ?? productDetails?.unitPrice ?? 0,
        discountedUnitPrice:
          offer && offer.discountedPrice > 0 && offer.discountedPrice < offer.originalPrice
            ? offer.discountedPrice
            : undefined,
        quantity,
        imageUrl: offer?.imageUrl || productDetails?.imageUrl,
      });
    }
    const optimisticSubtotal = nextItems.reduce((sum, item) => {
      const unit = item.discountedUnitPrice && item.discountedUnitPrice > 0 ? item.discountedUnitPrice : item.unitPrice;
      return sum + unit * item.quantity;
    }, 0);
    const optimistic: CartState = {
      cartId: snapshot?.cartId || "",
      storeId: targetStoreId,
      storeName: targetStoreName,
      items: nextItems,
      subtotal: optimisticSubtotal,
    };
    cartRef.current = optimistic;
    setCart(optimistic);
    if (targetStoreId) setCartStoreId(targetStoreId);

    try {
      const res = await authedFetch(`/api/customer/cart/items`, {
        method: "POST",
        body: JSON.stringify({ productId, quantity }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (seq === cartMutationSeqRef.current) {
          cartRef.current = snapshot ?? null;
          setCart(snapshot ?? null);
          if (snapshot?.storeId) setCartStoreId(snapshot.storeId);
          else setCartStoreId("");
        }
        if (redirectIfSignedOut(res.status)) return;
        if (res.status === 403) {
          setError("Shopping list requires a customer account. Register or sign in as a customer (not store owner).");
          return;
        }
        const message = String(body?.message ?? body?.title ?? "");
        const alreadyInCartQty = (snapshot?.items ?? [])
          .filter((i) => stockWatchId(i.productId) === productKey)
          .reduce((sum, i) => sum + i.quantity, 0);
        const trulyOutOfStock =
          /out of stock/i.test(message) ||
          (alreadyInCartQty <= 0 && /not enough stock/i.test(message));
        if (trulyOutOfStock) {
          markProductUnavailableLocally(productId);
          Alert.alert("Out of stock", "This item is unavailable. Want an alert when it’s back?", [
            { text: "Not now", style: "cancel" },
            { text: "Notify me", onPress: () => void watchStock(productId) },
          ]);
          return;
        }
        setError(message || `Add to cart failed (${res.status})`);
        return;
      }
      if (seq === cartMutationSeqRef.current) {
        applyCartBody(body, storeId, storeName);
      }
      setNotice(switchingStore ? `Switched cart to ${storeName || "new store"}` : "Added to your list");
    } catch (err) {
      if (seq === cartMutationSeqRef.current) {
        cartRef.current = snapshot ?? null;
        setCart(snapshot ?? null);
        if (snapshot?.storeId) setCartStoreId(snapshot.storeId);
        else setCartStoreId("");
      }
      setError(describeCaughtError(err));
    } finally {
      inFlightAddProductsRef.current.delete(productKey);
    }
  }

  async function updateCartQuantity(productId: string, quantity: number) {
    if (checkoutGroupOrderIdRef.current) return;
    if (shoppingGroupIdRef.current) {
      await updateGroupCartQuantity(productId, quantity);
      return;
    }
    if (quantity <= 0) return removeFromCart(productId);
    setError(null);
    const seq = ++cartMutationSeqRef.current;
    const snapshot = cartRef.current;
    if (snapshot) {
      const nextItems = snapshot.items.map((i) =>
        stockWatchId(i.productId) === stockWatchId(productId) ? { ...i, quantity } : i
      );
      const subtotal = nextItems.reduce((sum, item) => {
        const unit = item.discountedUnitPrice && item.discountedUnitPrice > 0 ? item.discountedUnitPrice : item.unitPrice;
        return sum + unit * item.quantity;
      }, 0);
      const optimistic = { ...snapshot, items: nextItems, subtotal };
      cartRef.current = optimistic;
      setCart(optimistic);
    }
    try {
      const res = await authedFetch(`/api/customer/cart/items`, {
        method: "PUT",
        body: JSON.stringify({ productId, quantity }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (seq === cartMutationSeqRef.current && snapshot) {
          cartRef.current = snapshot;
          setCart(snapshot);
        }
        if (redirectIfSignedOut(res.status)) return;
        setError(body?.message ?? `Update failed (${res.status})`);
        return;
      }
      if (seq === cartMutationSeqRef.current) {
        const next = applyCartBody(body);
        if (screen === "shoppingList" && next.storeId) {
          void loadFulfillmentOptions(next.storeId, {
            lat: deliveryLat,
            lng: deliveryLng,
            preserveSelection: true,
          });
        }
      }
    } catch (err) {
      if (seq === cartMutationSeqRef.current && snapshot) {
        cartRef.current = snapshot;
        setCart(snapshot);
      }
      setError(describeCaughtError(err));
    }
  }

  async function removeFromCart(productId: string) {
    if (checkoutGroupOrderIdRef.current) return;
    if (shoppingGroupIdRef.current) {
      await updateGroupCartQuantity(productId, 0);
      return;
    }
    setError(null);
    const seq = ++cartMutationSeqRef.current;
    const snapshot = cartRef.current;
    if (snapshot) {
      const nextItems = snapshot.items.filter((i) => stockWatchId(i.productId) !== stockWatchId(productId));
      const subtotal = nextItems.reduce((sum, item) => {
        const unit = item.discountedUnitPrice && item.discountedUnitPrice > 0 ? item.discountedUnitPrice : item.unitPrice;
        return sum + unit * item.quantity;
      }, 0);
      const optimistic = { ...snapshot, items: nextItems, subtotal };
      cartRef.current = optimistic;
      setCart(optimistic);
    }
    try {
      const res = await authedFetch(`/api/customer/cart/items/${productId}`, { method: "DELETE" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (seq === cartMutationSeqRef.current && snapshot) {
          cartRef.current = snapshot;
          setCart(snapshot);
        }
        if (redirectIfSignedOut(res.status)) return;
        setError(body?.message ?? `Remove failed (${res.status})`);
        return;
      }
      if (seq === cartMutationSeqRef.current) {
        const next = applyCartBody(body);
        if (next.items.length === 0) setNotice("Your list is empty.");
        else if (screen === "shoppingList" && next.storeId) {
          void loadFulfillmentOptions(next.storeId, {
            lat: deliveryLat,
            lng: deliveryLng,
            preserveSelection: true,
          });
        }
      }
    } catch (err) {
      if (seq === cartMutationSeqRef.current && snapshot) {
        cartRef.current = snapshot;
        setCart(snapshot);
      }
      setError(describeCaughtError(err));
    }
  }

  async function openGroups() {
    if (!requireSignIn("open Group Cart")) return;
    setScreen("groups");
    setError(null);
    try {
      const res = await authedFetch("/api/customer/groups", { method: "GET" });
      const body = await res.json().catch(() => []);
      if (redirectIfSignedOut(res.status)) return;
      if (!res.ok) throw new Error(groupRequestError(res.status, `Could not load Group Cart (${res.status})`));
      setGroups((Array.isArray(body) ? body : []).map(normalizeGroupSummary));
    } catch (err) {
      setError(describeCaughtError(err));
    }
  }

  async function refreshGroupQuiet(groupId: string) {
    if (!accessToken) return;
    try {
      const res = await authedFetch(`/api/customer/groups/${groupId}`, { method: "GET" });
      if (!res.ok) return;
      const detail = normalizeGroupDetail(await res.json().catch(() => ({})));
      if (groupDetailRef.current?.groupId && groupDetailRef.current.groupId !== groupId) return;
      setGroupDetail(detail);
    } catch {
      // The open Group Cart stays as it was if a background refresh fails.
    }
  }

  async function updateGroupCartQuantity(productId: string, quantity: number) {
    const groupId = shoppingGroupIdRef.current;
    if (!groupId) return;
    const item = myGroupItem(groupDetailRef.current, productId, currentUserId);
    if (!item) {
      if (quantity > 0) await addToCart(productId, quantity);
      return;
    }
    setError(null);
    try {
      const res = await authedFetch(`/api/customer/groups/${groupId}/items/${item.itemId}`, {
        method: "PUT",
        body: JSON.stringify({ quantity }),
      });
      const body = await res.json().catch(() => ({}));
      if (redirectIfSignedOut(res.status)) return;
      if (!res.ok) throw new Error(String(body?.message ?? groupRequestError(res.status, `Could not update the Group Cart (${res.status})`)));
      setGroupDetail(normalizeGroupDetail(body));
    } catch (err) {
      setError(describeCaughtError(err));
    }
  }

  async function openGroup(groupId: string) {
    if (!requireSignIn("open this Group Cart")) return;
    setScreen("group", { forcePush: true });
    setError(null);
    try {
      const res = await authedFetch(`/api/customer/groups/${groupId}`, { method: "GET" });
      const body = await res.json().catch(() => ({}));
      if (redirectIfSignedOut(res.status)) return;
      if (!res.ok) throw new Error(String(body?.message ?? groupRequestError(res.status, `Could not open Group Cart (${res.status})`)));
      const detail = normalizeGroupDetail(body);
      setGroupDetail(detail);
      if (detail.addedNotice) setNotice(detail.addedNotice);
    } catch (err) {
      setError(describeCaughtError(err));
    }
  }

  async function createGroup() {
    if (!requireSignIn("create a Group Cart")) return;
    setLoading(true);
    try {
      const res = await authedFetch("/api/customer/groups", {
        method: "POST",
        body: JSON.stringify({ name: groupNameDraft.trim() }),
      });
      const body = await res.json().catch(() => ({}));
      if (redirectIfSignedOut(res.status)) return;
      if (!res.ok) throw new Error(String(body?.message ?? groupRequestError(res.status, `Could not create Group Cart (${res.status})`)));
      setGroupNameDraft("");
      const detail = normalizeGroupDetail(body);
      setGroupDetail(detail);
      setScreen("group", { forcePush: true });
    } catch (err) {
      setError(describeCaughtError(err));
    } finally {
      setLoading(false);
    }
  }

  async function mutateGroup(path: string, method: string, payload?: unknown) {
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(path, {
        method,
        body: payload === undefined ? undefined : JSON.stringify(payload),
      });
      if (res.status === 204) {
        setShoppingGroupId(null);
        setShoppingGroupName("");
        await openGroups();
        return;
      }
      const body = await res.json().catch(() => ({}));
      if (redirectIfSignedOut(res.status)) return;
      if (!res.ok) throw new Error(String(body?.message ?? groupRequestError(res.status, `Group Cart update failed (${res.status})`)));
      setGroupDetail(normalizeGroupDetail(body));
    } catch (err) {
      setError(describeCaughtError(err));
    } finally {
      setLoading(false);
    }
  }

  async function openJoinInvite(token: string) {
    setPendingJoinToken(token);
    setScreen("groupJoin", { forcePush: true });
    try {
      const res = await fetch(`${API}/api/customer/groups/invite/${encodeURIComponent(token)}`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(String(body?.message ?? "This invite link is not valid."));
      setJoinPreview(normalizeInvitePreview(body));
    } catch (err) {
      setJoinPreview({
        groupName: "Group Cart",
        hostFirstName: "Host",
        memberCount: 0,
        canJoin: false,
        blockReason: describeCaughtError(err),
      });
    }
  }

  async function joinPendingGroup() {
    if (!pendingJoinToken) return;
    if (!requireSignIn("join this Group Cart")) return;
    setLoading(true);
    try {
      const res = await authedFetch(`/api/customer/groups/join/${encodeURIComponent(pendingJoinToken)}`, {
        method: "POST",
      });
      const body = await res.json().catch(() => ({}));
      if (redirectIfSignedOut(res.status)) return;
      if (!res.ok) throw new Error(String(body?.message ?? groupRequestError(res.status, `Could not join (${res.status})`)));
      const detail = normalizeGroupDetail(body);
      setGroupDetail(detail);
      consumedJoinTokenRef.current = pendingJoinToken;
      pendingJoinTokenRef.current = null;
      setPendingJoinToken(null);
      applyStack(["group"]);
      syncWebHistory("group", "replace");
    } catch (err) {
      setError(describeCaughtError(err));
    } finally {
      setLoading(false);
    }
  }

  async function startGroupCheckout(groupOrderId: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(`/api/customer/groups/orders/${groupOrderId}/checkout`, { method: "GET" });
      const body = await res.json().catch(() => ({}));
      if (redirectIfSignedOut(res.status)) return;
      if (!res.ok) throw new Error(String(body?.message ?? groupRequestError(res.status, `Could not start checkout (${res.status})`)));
      const items = (Array.isArray(body.items) ? body.items : Array.isArray(body.Items) ? body.Items : []).map(normalizeCartItem);
      const storeId = String(body.storeId ?? body.StoreId ?? "");
      const next = {
        cartId: groupOrderId,
        storeId,
        storeName: String(body.storeName ?? body.StoreName ?? "Store"),
        items,
        subtotal: Number(body.subtotal ?? body.Subtotal ?? 0),
      };
      setCheckoutGroupOrderId(groupOrderId);
      checkoutGroupOrderIdRef.current = groupOrderId;
      cartRef.current = next;
      setCart(next);
      setCartStoreId(storeId);
      setScreen("shoppingList", { forcePush: true });
      const checkoutAddress = await loadAddresses();
      await loadFulfillmentOptions(storeId, {
        preserveSelection: false,
        lat: checkoutAddress?.latitude ?? deliveryLat,
        lng: checkoutAddress?.longitude ?? deliveryLng,
      });
    } catch (err) {
      setError(describeCaughtError(err));
    } finally {
      setLoading(false);
    }
  }

  async function restorePersonalCartAfterGroupCheckout() {
    const cached = await loadCachedCart();
    const storeId = cached?.storeId || (await loadCachedCartStoreId());
    if (cached && cached.items.length > 0) {
      cartRef.current = cached;
      setCart(cached);
      if (cached.storeId) setCartStoreId(cached.storeId);
    } else {
      cartRef.current = null;
      setCart(null);
    }
    if (!storeId || !accessToken) return;
    try {
      const res = await authedFetch(`/api/customer/cart?storeId=${storeId}`, { method: "GET" });
      if (res.ok) applyCartBody(await res.json().catch(() => ({})));
    } catch {
      // The personal cart stays as it was cached if the refresh fails.
    }
  }

  async function openCart() {
    if (!requireSignIn("open your cart")) return;
    if (checkoutGroupOrderIdRef.current) {
      setScreen("shoppingList");
      return;
    }
    if (shoppingGroupId && !checkoutGroupOrderId) {
      await openGroup(shoppingGroupId);
      return;
    }
    const fromStoreBrowse =
      screen === "storeDetails" || screen === "storeCatalog" || screen === "product";
    setScreen("shoppingList", fromStoreBrowse ? { forcePush: true } : undefined);
    setError(null);

    const storeId = cartStoreId || cart?.storeId || (await loadCachedCartStoreId());
    // Empty list is a normal state — show Cart with Browse CTA, don't flash an error banner.
    if (!storeId) {
      if (!cart) setCart(null);
      return;
    }
    if (storeId !== cartStoreId) setCartStoreId(storeId);

    setLoading(true);
    const seq = cartMutationSeqRef.current;
    try {
      const res = await authedFetch(`/api/customer/cart?storeId=${storeId}`, { method: "GET" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        // Keep the in-memory / cached cart visible if the refresh fails.
        if (redirectIfSignedOut(res.status)) return;
        if (!(cartRef.current && cartRef.current.items.length > 0)) {
          setError(res.status === 404 ? null : `Shopping list load failed (${res.status})`);
        }
        return;
      }
      if (seq === cartMutationSeqRef.current) {
        applyCartBody(body, storeId);
      }
      const checkoutAddress = await loadAddresses();
      await Promise.all([
        loadFulfillmentOptions(storeId, {
          preserveSelection: true,
          lat: checkoutAddress?.latitude ?? deliveryLat,
          lng: checkoutAddress?.longitude ?? deliveryLng,
          line1: checkoutAddress?.line1,
          line2: checkoutAddress?.line2,
          city: checkoutAddress?.city,
          postalCode: checkoutAddress?.postalCode,
          phone: checkoutAddress?.phone,
        }),
        loadWallet(storeId),
      ]);
    } catch (err) {
      if (!(cart && cart.items.length > 0)) setError(describeCaughtError(err));
    } finally {
      setLoading(false);
    }
  }

  async function loadProfile(retry = 0) {
    const gen = ++profileLoadGenRef.current;
    const hadProfile = Boolean(accountProfileRef.current);
    setProfileStatus((prev) => (prev === "ready" && hadProfile ? "ready" : "loading"));
    try {
      // 20s — /me is cheap but cold starts + post-login traffic used to trip 12s often.
      const res = await authedFetch(`/api/auth/me`, { method: "GET" }, true, 20000);
      if (gen !== profileLoadGenRef.current) return;
      if (!res.ok) {
        if (res.status === 401) {
          setProfileStatus("idle");
          return;
        }
        if (!accountProfileRef.current) {
          if (retry < 1 && (res.status >= 500 || res.status === 429 || res.status === 0)) {
            await new Promise((r) => setTimeout(r, 600));
            if (gen === profileLoadGenRef.current) await loadProfile(retry + 1);
            return;
          }
          setProfileStatus("error");
          setError(`Could not load profile (${res.status}).`);
        }
        return;
      }
      const body = await res.json().catch(() => ({}));
      if (gen !== profileLoadGenRef.current) return;
      const profile = normalizeAccountProfile(body);
      setAccountProfile(profile);
      accountProfileRef.current = profile;
      setProfileFullName(profile.fullName);
      setProfilePhone(profile.phoneNumber ?? "");
      setProfileEmail(isPlaceholderAppleEmail(profile.email) ? "" : profile.email);
      // Never put Apple stand-in emails into the shared login email field.
      setEmail(isPlaceholderAppleEmail(profile.email) ? "" : profile.email);
      setProfileStatus("ready");
      void persistAccountProfile(profile);
    } catch (err) {
      if (gen !== profileLoadGenRef.current) return;
      if (!accountProfileRef.current) {
        if (retry < 1) {
          await new Promise((r) => setTimeout(r, 600));
          if (gen === profileLoadGenRef.current) await loadProfile(retry + 1);
          return;
        }
        setProfileStatus("error");
        setError(describeCaughtError(err));
      }
    }
  }

  async function saveDealReminders(enabled: boolean) {
    const previous = accountProfileRef.current;
    if (previous) {
      const next = { ...previous, dealRemindersEnabled: enabled };
      setAccountProfile(next);
      accountProfileRef.current = next;
    }
    try {
      const res = await authedFetch(`/api/customer/deal-reminders`, {
        method: "PUT",
        body: JSON.stringify({ enabled }),
      });
      if (!res.ok) throw new Error(`Could not save deal reminders (${res.status})`);
      if (accountProfileRef.current) void persistAccountProfile(accountProfileRef.current);
    } catch (err) {
      if (previous) {
        setAccountProfile(previous);
        accountProfileRef.current = previous;
      }
      setError(describeCaughtError(err));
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
    const needsEmail = isPlaceholderAppleEmail(accountProfile?.email);
    if (needsEmail && !profileEmail.trim()) {
      setError("Enter your email address.");
      return;
    }
    if (needsEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profileEmail.trim())) {
      setError("Enter a valid email address.");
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
          ...(needsEmail ? { email: profileEmail.trim() } : {}),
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
      setProfileEmail(isPlaceholderAppleEmail(profile.email) ? "" : profile.email);
      setEmail(isPlaceholderAppleEmail(profile.email) ? "" : profile.email);
      setEditingProfile(false);
      setNotice("Profile updated.");
      void persistAccountProfile(profile);
    } finally {
      setLoading(false);
    }
  }

  async function loadAddresses(opts?: { autoSelectForCheckout?: boolean }): Promise<NormalizedAddress | null> {
    try {
      const res = await authedFetch(`/api/customer/addresses`, { method: "GET" });
      if (!res.ok) return null;
      const body = await res.json().catch(() => []);
      const list = (Array.isArray(body) ? body : []).map(normalizeAddress);
      setSavedAddresses(list);
      if (opts?.autoSelectForCheckout === false) return null;
      const preferred =
        (selectedAddressId ? list.find((a) => a.addressId === selectedAddressId) : null) ??
        list.find((a) => a.isDefault) ??
        list[0] ??
        null;
      if (preferred && !deliveryLine1.trim()) {
        applyAddressToForm(preferred);
      }
      return preferred;
    } catch {
      // Non-blocking — inline address entry still works.
      return null;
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
    if (address.latitude == null || address.longitude == null) {
      void locateDeliveryAddress({
        line1: address.line1,
        line2: address.line2,
        city: address.city,
        postalCode: address.postalCode,
        quiet: true,
      });
    }
  }

  function clearDeliveryCoordinates() {
    setDeliveryLat(null);
    setDeliveryLng(null);
  }

  async function locateDeliveryAddress(opts?: {
    line1?: string;
    line2?: string | null;
    city?: string;
    postalCode?: string;
    quiet?: boolean;
  }): Promise<{ ok: true; latitude: number; longitude: number } | { ok: false }> {
    setLocatingDelivery(true);
    if (!opts?.quiet) setError(null);
    try {
      const result = await geocodeDeliveryAddress({
        line1: opts?.line1 ?? deliveryLine1,
        line2: opts?.line2 ?? deliveryLine2,
        city: opts?.city ?? deliveryCity,
        postalCode: opts?.postalCode ?? deliveryPostal,
      });
      if (!result.ok) {
        if (!opts?.quiet) setError(result.message);
        return { ok: false };
      }
      setDeliveryLat(result.latitude);
      setDeliveryLng(result.longitude);
      if (!opts?.quiet) {
        setNotice("Delivery address located — we use this pin to check the store's delivery radius.");
      }
      return { ok: true, latitude: result.latitude, longitude: result.longitude };
    } catch (err) {
      if (!opts?.quiet) setError(describeCaughtError(err));
      return { ok: false };
    } finally {
      setLocatingDelivery(false);
    }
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
    if (!addressId) {
      setError("Could not delete address.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await authedFetch(`/api/customer/addresses/${addressId}`, { method: "DELETE" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body?.message ?? `Could not delete address (${res.status})`);
        return;
      }
      setSavedAddresses((prev) => prev.filter((a) => a.addressId !== addressId));
      if (selectedAddressId === addressId || editingAddressId === addressId) {
        setSelectedAddressId(null);
        setEditingAddressId(null);
        setAddressLabel("Home");
        setDeliveryLine1("");
        setDeliveryLine2("");
        setDeliveryCity("");
        setDeliveryPostal("");
        setDeliveryPhone("");
        setDeliveryLat(null);
        setDeliveryLng(null);
        setShowAddressForm(false);
        setAccountShowAddressForm(false);
      }
      await loadAddresses({ autoSelectForCheckout: false });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete address.");
    } finally {
      setLoading(false);
    }
  }

  const fulfillmentReqSeqRef = useRef(0);
  const fulfillmentInflightKeyRef = useRef<string | null>(null);

  function fulfillmentQuery(
    storeId: string,
    opts?: {
      lat?: number | null;
      lng?: number | null;
      line1?: string;
      line2?: string;
      city?: string;
      postalCode?: string;
      phone?: string;
    }
  ) {
    const params = new URLSearchParams({ storeId });
    const lat = opts?.lat ?? deliveryLat;
    const lng = opts?.lng ?? deliveryLng;
    if (lat != null && lng != null) {
      params.set("lat", String(lat));
      params.set("lng", String(lng));
    }
    const line1 = (opts?.line1 ?? deliveryLine1).trim();
    const line2 = (opts?.line2 ?? deliveryLine2).trim();
    const city = (opts?.city ?? deliveryCity).trim();
    const postalCode = (opts?.postalCode ?? deliveryPostal).trim();
    if (line1) params.set("line1", line1);
    if (line2) params.set("line2", line2);
    if (city) params.set("city", city);
    if (postalCode) params.set("postalCode", postalCode);
    const phone = (opts?.phone ?? deliveryPhone).trim() || profilePhone.trim();
    if (phone) params.set("phone", phone);
    if (checkoutGroupOrderIdRef.current) params.set("groupOrderId", checkoutGroupOrderIdRef.current);
    return { params, line1, city, postalCode, phone };
  }

  function applyFulfillmentBody(body: unknown, preserveSelection?: boolean) {
    const optionsRaw = pick<unknown[]>(body, "options", "Options") ?? [];
    const options = optionsRaw
      .map(normalizeFulfillmentOption)
      .filter((option) => DOORDASH_ENABLED || option.type !== 2);
    setFulfillmentOptions(options);
    setStorePickupHours(normalizePickupHoursDays(body));
    setStoreTodayHours(str(body, "todayHours", "TodayHours") || null);
    const desc = str(body, "deliveryDescription", "DeliveryDescription");
    setDeliveryDescription(desc || null);
    setFulfillmentLoadError(null);
    if (!preserveSelection) {
      const firstAvailable = options.find((o) => o.available);
      if (firstAvailable) {
        setFulfillmentType(firstAvailable.type);
        setPaymentMethod(firstAvailable.allowedPaymentMethods[0] ?? 0);
      }
    }
    return options;
  }

  async function loadFulfillmentOptions(
    storeId: string,
    opts?: {
      lat?: number | null;
      lng?: number | null;
      preserveSelection?: boolean;
      line1?: string;
      line2?: string;
      city?: string;
      postalCode?: string;
      phone?: string;
    }
  ) {
    const query = fulfillmentQuery(storeId, opts);
    const inflightKey = query.params.toString();
    if (fulfillmentInflightKeyRef.current === inflightKey) return;
    const reqSeq = ++fulfillmentReqSeqRef.current;
    fulfillmentInflightKeyRef.current = inflightKey;
    setFulfillmentLoadError(null);
    try {
      const previewParams = new URLSearchParams(query.params);
      previewParams.set("quoteDoorDash", "false");
      const preview = await authedFetch(`/api/customer/fulfillment-options?${previewParams.toString()}`, {
        method: "GET",
      });
      if (reqSeq !== fulfillmentReqSeqRef.current) return;
      if (!preview.ok) {
        setFulfillmentLoadError(`Could not load delivery options (${preview.status}).`);
        return;
      }
      const previewBody = await preview.json().catch(() => ({}));
      const previewOptions = applyFulfillmentBody(previewBody, opts?.preserveSelection);
      const doorDash = previewOptions.find((option) => option.type === 2);
      const addressReady = Boolean(query.line1 && query.city && query.postalCode);
      if (!doorDash || !addressReady) return;

      const quoteParams = new URLSearchParams(query.params);
      quoteParams.set("quoteDoorDash", "true");
      const quoted = await authedFetch(
        `/api/customer/fulfillment-options?${quoteParams.toString()}`,
        { method: "GET" },
        true,
        20000
      );
      if (reqSeq !== fulfillmentReqSeqRef.current) return;
      if (!quoted.ok) {
        setFulfillmentOptions((current) =>
          current.map((option) =>
            option.type === 2
              ? { ...option, available: false, blockReason: "DoorDash pricing is taking too long. Try again." }
              : option
          )
        );
        return;
      }
      const quoteBody = await quoted.json().catch(() => ({}));
      applyFulfillmentBody(quoteBody, true);
    } catch (err) {
      if (reqSeq !== fulfillmentReqSeqRef.current) return;
      const message = describeCaughtError(err);
      setFulfillmentLoadError(message);
      setFulfillmentOptions((current) =>
        current.map((option) =>
          option.type === 2 && !option.available
            ? { ...option, blockReason: "DoorDash pricing is taking too long. Try again." }
            : option
        )
      );
    } finally {
      if (fulfillmentInflightKeyRef.current === inflightKey) fulfillmentInflightKeyRef.current = null;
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
          if (fix.reason === "permission_denied" || fix.reason === "services_disabled") {
            if (Platform.OS === "web") setError(fix.message);
            else {
              Alert.alert("Location needed", fix.message, [
                { text: "Not now", style: "cancel" },
                { text: "Open Settings", onPress: () => void openAppSettings() },
              ]);
            }
          } else {
            setError(fix.message);
          }
        }
        return;
      }

      const { latitude, longitude } = fix;
      setDeliveryLat(latitude);
      setDeliveryLng(longitude);

      const place = await reverseGeocodeCoords(latitude, longitude);
      if (place.ok) {
        if (place.line1) setDeliveryLine1(place.line1);
        if (place.city) setDeliveryCity(place.city);
        if (place.postalCode) setDeliveryPostal(place.postalCode);
        setNotice("Using where you are now. Edit the address if home is different.");
      } else {
        setNotice("Location pin set — enter street, city, and postcode manually.");
      }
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
      let orderLat = deliveryLat;
      let orderLng = deliveryLng;

      if (fulfillmentType === 0) {
        const planned = new Date(`${pickupDate}T${pickupTime}:00`);
        if (Number.isNaN(planned.getTime())) {
          setError("Enter a valid pickup date and time.");
          return;
        }
        if (planned.getTime() <= Date.now() - 5 * 60 * 1000) {
          setError("That pickup time has already passed. Choose a later date or time when you will collect.");
          return;
        }
        const hoursError = pickupOutsideStoreHours(pickupDate, pickupTime, storePickupHours);
        if (hoursError) {
          setError(hoursError);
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
        if (orderLat == null || orderLng == null) {
          const located = await locateDeliveryAddress({ quiet: false });
          if (!located.ok) {
            setError(
              'Enter your home delivery address, then tap "Locate this address" so we can check the store radius.'
            );
            return;
          }
          orderLat = located.latitude;
          orderLng = located.longitude;
        }
        if (deliveryPreference === 4 && !deliveryPreferenceNote.trim()) {
          setError("Enter your custom delivery instructions.");
          return;
        }
      }

      const res = await authedFetch(`/api/customer/orders`, {
        method: "POST",
        body: JSON.stringify({
          storeId: cartStoreId,
          fulfillmentType,
          // Click & collect is online payment only.
          paymentMethod: fulfillmentType === 0 ? 2 : paymentMethod,
          // Cash on delivery: the service fee is charged by card now, the rest is paid in cash.
          payServiceFeeOnline: fulfillmentType !== 0 && paymentMethod === 1,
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
                  latitude: orderLat,
                  longitude: orderLng,
                },
          customerNotes: pickupNotes.trim() || null,
          allowBrandSubstitution,
          useWalletCredit,
          groupOrderId: checkoutGroupOrderId,
          deliveryPreference: fulfillmentType === 0 ? null : deliveryPreference,
          deliveryPreferenceNote:
            fulfillmentType === 0 ? null : deliveryPreferenceNote.trim() || null,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          body?.message ??
          body?.detail ??
          body?.title ??
          `Checkout failed (${res.status})`;
        setError(String(msg));
        return;
      }
      const order = normalizeOrder(body);
      setLastOrder(order);
      // Refresh this store's wallet so the deducted balance is visible immediately.
      void loadWallet(cartStoreId || undefined);
      const placedGroupOrder = Boolean(checkoutGroupOrderId);
      if (!order.paymentRequired) setCheckoutGroupOrderId(null);
      if (order.paymentRequired) {
        setNotice(
          placedGroupOrder
            ? "Pay now to confirm. If you cancel, the items stay in the Group Cart."
            : "Pay now to confirm. If you cancel, the items stay in your cart."
        );
        setScreen("payOrder");
      } else if (placedGroupOrder) {
        setAllowBrandSubstitution(false);
        await restorePersonalCartAfterGroupCheckout();
        setNotice("Group Cart order placed. Your own cart is unchanged.");
        setScreen("scheduleConfirm");
      } else {
        setCart(null);
        setCartStoreId("");
        setAllowBrandSubstitution(false);
        void clearCartCache();
        setNotice(
          fulfillmentType === 0
            ? "Payment received — the store has your click & collect list."
            : "Order placed — the store will prepare your delivery."
        );
        setScreen("scheduleConfirm");
      }
    } finally {
      setLoading(false);
    }
  }

  async function loadOrderAfterPayment(order: {
    orderId: string;
    paymentMethod: number;
    paymentStatus: number;
    paymentRequired?: boolean;
    serviceFeeOnline?: boolean;
  }) {
    const pendingOnline =
      (order.paymentMethod === 2 || order.serviceFeeOnline === true) &&
      (order.paymentStatus === 1 || order.paymentRequired === true);
    if (!pendingOnline) return refreshOrder(authedFetch, order.orderId);
    try {
      return await confirmOrderPayment(authedFetch, order.orderId);
    } catch {
      return refreshOrder(authedFetch, order.orderId);
    }
  }

  function rememberPaidOrder(order: NormalizedOrder) {
    if (order.paymentStatus !== 2 && order.paymentRequired) return;
    const paidGroupOrder = Boolean(checkoutGroupOrderIdRef.current);
    setCheckoutGroupOrderId(null);
    checkoutGroupOrderIdRef.current = null;
    setAllowBrandSubstitution(false);
    if (paidGroupOrder) {
      void restorePersonalCartAfterGroupCheckout();
    } else {
      setCart(null);
      setCartStoreId("");
      void clearCartCache();
    }
    setScreen("scheduleConfirm");
  }

  async function syncOrderPaymentStatus(orderId: string, opts?: { cancelled?: boolean }) {
    let refreshed = opts?.cancelled
      ? await refreshOrder(authedFetch, orderId)
      : await confirmOrderPayment(authedFetch, orderId).catch(() => refreshOrder(authedFetch, orderId));
    let normalized = normalizeOrder(refreshed);
    if (!opts?.cancelled) {
      for (
        let attempt = 0;
        attempt < 5 && (normalized.paymentMethod === 2 || normalized.serviceFeeOnline) && normalized.paymentStatus === 1;
        attempt++
      ) {
        await new Promise((resolve) => setTimeout(resolve, 400));
        refreshed = await confirmOrderPayment(authedFetch, orderId).catch(() => refreshOrder(authedFetch, orderId));
        normalized = normalizeOrder(refreshed);
      }
    }
    setLastOrder((current) => (!current || current.orderId === orderId ? normalized : current));
    setMyOrders((prev) => prev.map((order) => (order.orderId === orderId ? normalized : order)));
    if (normalized.paymentStatus === 2 || normalized.paymentRequired === false) {
      setNotice("Payment received. The store will prepare your order.");
      setError(null);
      rememberPaidOrder(normalized);
    } else if (normalized.paymentStatus === 3) {
      setError("Payment failed. You can try again.");
    } else if (opts?.cancelled) {
      setNotice("Payment cancelled. Your order is saved — you can pay anytime from My orders.");
      setError(null);
    } else if ((normalized.paymentMethod === 2 || normalized.serviceFeeOnline) && normalized.paymentStatus === 1) {
      setError("Payment is still confirming. Open My orders in a moment.");
    }
    return normalized;
  }

  async function payForOrder(orderId: string) {
    setLoading(true);
    setError(null);
    try {
      if (Platform.OS === "web") {
        // In-app Stripe Payment Element (no popup / hosted Checkout window).
        const order =
          lastOrder?.orderId === orderId
            ? lastOrder
            : myOrders.find((o) => o.orderId === orderId) ?? null;
        if (order) {
          setLastOrder(order);
        } else {
          const refreshed = await refreshOrder(authedFetch, orderId);
          setLastOrder(normalizeOrder(refreshed));
        }
        setScreen("payOrder");
        return;
      }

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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start payment.");
    } finally {
      setLoading(false);
    }
  }

  async function loadSpending(query: { period: string; from?: string; to?: string }) {
    if (query.period === "custom") {
      const from = (query.from ?? "").trim();
      const to = (query.to ?? "").trim();
      if (!from || !to || from > to) {
        setSpentSummary(null);
        return;
      }
      const today = (() => {
        const d = new Date();
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${y}-${m}-${day}`;
      })();
      if (from > today || to > today) {
        setSpentSummary(null);
        return;
      }
    }
    const params = new URLSearchParams({ period: query.period });
    if (query.from) params.set("from", query.from);
    if (query.to) params.set("to", query.to);
    try {
      const res = await authedFetch(`/api/customer/orders/spent?${params.toString()}`, { method: "GET" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return;
      setSpentSummary({
        total: num(body, "totalAmount", "TotalAmount"),
        count: num(body, "orderCount", "OrderCount"),
      });
    } catch {
      // The orders already on screen still show a total.
    }
  }

  async function loadMyOrders() {
    if (!requireSignIn("view your orders")) return;
    // Open the tab immediately — waiting on the API made Orders feel broken on slow/cold starts.
    setScreen("pickupVisits");
    setError(null);
    setLoading(true);
    try {
      const res = await authedFetch(`/api/customer/orders`, { method: "GET" });
      const body = await res.json().catch(() => []);
      if (!res.ok) {
        if (redirectIfSignedOut(res.status)) return;
        setError(describeHttpError(res.status, `Could not load orders (${res.status})`));
        return;
      }
      setMyOrders((Array.isArray(body) ? body : []).map(normalizeOrder));
    } catch (err) {
      setError(describeCaughtError(err));
    } finally {
      setLoading(false);
    }
  }

  async function openOrderDetails(orderId: string, opts?: { openReturn?: boolean }) {
    const cached =
      (lastOrder?.orderId === orderId ? lastOrder : null) ||
      myOrders.find((o) => o.orderId === orderId) ||
      null;
    if (cached) {
      setLastOrder(cached);
      setOpenReturnOnDetails(Boolean(opts?.openReturn) && cached.canRequestReturn);
      setScreen("orderDetails");
    }
    setLoading(true);
    setError(null);
    try {
      const body = await refreshOrder(authedFetch, orderId);
      const order = normalizeOrder(body);
      setLastOrder(order);
      setOpenReturnOnDetails(Boolean(opts?.openReturn) && order.canRequestReturn);
      if (!cached) setScreen("orderDetails");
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

  async function loadWallet(forStoreId?: string) {
    try {
      const qs = forStoreId ? `?storeId=${encodeURIComponent(forStoreId)}` : "";
      const res = await authedFetch(`/api/customer/wallet${qs}`, { method: "GET" });
      if (!res.ok) return;
      const body = await res.json().catch(() => ({}));
      setWalletBalance(num(body, "balance", "Balance"));
      const balancesRaw = pick<unknown[]>(body, "storeBalances", "StoreBalances") ?? [];
      setStoreWalletBalances(
        balancesRaw.map((row) => ({
          storeId: str(row, "storeId", "StoreId"),
          storeName: str(row, "storeName", "StoreName"),
          balance: num(row, "balance", "Balance"),
        }))
      );
    } catch {
      /* non-blocking */
    }
  }

  async function requestReturn(
    orderId: string,
    opts: { reason: string; photoUri: string; refundToWallet: boolean }
  ) {
    if (Platform.OS === "web") {
      Alert.alert(
        "Use the phone app",
        "Return photos must be submitted from the mobile app or Expo Go."
      );
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("reason", opts.reason.trim());
      form.append("refundToWallet", String(opts.refundToWallet));
      const name = opts.photoUri.split("/").pop() || "return.jpg";
      const ext = name.includes(".") ? name.split(".").pop()?.toLowerCase() : "jpg";
      const mime =
        ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : ext === "gif" ? "image/gif" : "image/jpeg";
      form.append("photo", {
        uri: opts.photoUri,
        name: name.includes(".") ? name : `return.${ext || "jpg"}`,
        type: mime,
      } as unknown as Blob);

      const res = await authedFetch(
        `/api/customer/orders/${orderId}/return`,
        {
          method: "POST",
          body: form,
        },
        true,
        60000
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          body?.message ??
          body?.detail ??
          body?.title ??
          describeHttpError(res.status, `Return failed (${res.status})`);
        setError(String(msg));
        return;
      }
      const order = normalizeOrder(body);
      setLastOrder(order);
      setMyOrders((prev) => prev.map((o) => (o.orderId === order.orderId ? order : o)));
      setOpenReturnOnDetails(false);
      await loadWallet();
      setNotice("Return submitted — the store will review your photo and reason.");
      setScreen("orderDetails");
    } catch (err) {
      const msg = describeCaughtError(err);
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  async function loadPickupVisits() {
    await loadMyOrders();
  }

  async function loadScanNearbyStores() {
    setScanNearbyLoading(true);
    setScanNearbyError(null);
    try {
      const fix = await getLocationFix({ highAccuracy: false, maxAccuracyMeters: null });
      if (!fix.ok) {
        const allRes = await authedFetch(`/api/customer/stores?q=`, { method: "GET" });
        if (allRes.ok) {
          const allBody = await allRes.json().catch(() => []);
          setScanNearbyStores((Array.isArray(allBody) ? allBody : []).map(normalizeStore));
          setScanNearbyError("Location unavailable — showing all stores. Or type a store name.");
        } else {
          setScanNearbyStores([]);
          setScanNearbyError(fix.message || "Location unavailable. Type a store name instead.");
        }
        return;
      }
      const { latitude, longitude } = fix;
      const res = await authedFetch(
        `/api/customer/nearby-stores?latitude=${latitude}&longitude=${longitude}&radiusKm=40`,
        { method: "GET" }
      );
      const body = await res.json().catch(() => []);
      if (!res.ok) {
        setScanNearbyStores([]);
        setScanNearbyError(describeHttpError(res.status, `Could not load nearby stores (${res.status})`));
        return;
      }
      let stores = (Array.isArray(body) ? body : []).map(normalizeStore);
      if (stores.length === 0) {
        const allRes = await authedFetch(`/api/customer/stores?q=`, { method: "GET" });
        if (allRes.ok) {
          const allBody = await allRes.json().catch(() => []);
          stores = (Array.isArray(allBody) ? allBody : []).map(normalizeStore);
        }
        if (stores.length === 0) {
          setScanNearbyError("No stores found. Type a store name to search.");
        }
      }
      setScanNearbyStores(stores);
    } catch (err) {
      setScanNearbyStores([]);
      setScanNearbyError(describeCaughtError(err));
    } finally {
      setScanNearbyLoading(false);
    }
  }

  const searchStoresForScan = useCallback(
    async (query: string): Promise<ScanStoreChoice[]> => {
      const q = query.trim();
      if (q.length < 2) return [];
      const [suggestRes, storesRes] = await Promise.all([
        authedFetch(`/api/customer/suggest?${new URLSearchParams({ q, mode: "stores", limit: "8" })}`, {
          method: "GET",
        }),
        authedFetch(`/api/customer/stores?q=${encodeURIComponent(q)}`, { method: "GET" }),
      ]);
      const suggestBody = await suggestRes.json().catch(() => ({}));
      const storesBody = await storesRes.json().catch(() => []);
      const fromSuggest = (
        Array.isArray(suggestBody.stores)
          ? suggestBody.stores
          : Array.isArray(suggestBody.Stores)
            ? suggestBody.Stores
            : []
      ).map((s: Record<string, unknown>) => ({
        storeId: String(s.storeId ?? s.StoreId ?? ""),
        name: String(s.name ?? s.Name ?? "Store"),
        subtitle: (s.city ?? s.City) ? String(s.city ?? s.City) : undefined,
      }));
      const fromSearch = (Array.isArray(storesBody) ? storesBody : [])
        .map(normalizeStore)
        .map((s) => ({
          storeId: s.storeId,
          name: s.name,
          subtitle: [s.city, s.addressLine1].filter(Boolean).join(" · ") || undefined,
          distanceKm: s.distanceKm,
        }));
      const seen = new Set<string>();
      const merged: ScanStoreChoice[] = [];
      for (const row of [...fromSuggest, ...fromSearch]) {
        if (!row.storeId || seen.has(row.storeId)) continue;
        seen.add(row.storeId);
        merged.push(row);
      }
      return merged;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [accessToken]
  );

  async function lookupBarcodeSuggestions(barcode: string, storeId?: string): Promise<Array<{
    productId: string;
    storeId: string;
    storeName: string;
    productName: string;
  }>> {
    const params = new URLSearchParams({
      q: barcode,
      mode: "products",
      limit: "8",
    });
    if (storeId) params.set("storeId", storeId);
    const res = await authedFetch(`/api/customer/suggest?${params}`, { method: "GET" });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return [];
    const products = Array.isArray(body.products)
      ? body.products
      : Array.isArray(body.Products)
        ? body.Products
        : [];
    return products
      .map((p: Record<string, unknown>) => ({
        productId: String(p.productId ?? p.ProductId ?? ""),
        storeId: String(p.storeId ?? p.StoreId ?? ""),
        storeName: String(p.storeName ?? p.StoreName ?? ""),
        productName: String(p.name ?? p.Name ?? p.productName ?? p.ProductName ?? ""),
      }))
      .filter((p: { productId: string }) => Boolean(p.productId));
  }

  async function resolveScannedBarcodeAtStore(store: ScanStoreChoice, barcode: string) {
    setScanStorePickerOpen(false);
    setPendingScanBarcode("");
    setSearchMode("products");
    setSelectedCategory(null);
    setSearchSuggestions([]);
    setLoading(true);
    setError(null);
    try {
      // Use the same suggest matcher that powers the typeahead under the search bar.
      let hits = await lookupBarcodeSuggestions(barcode, store.storeId);
      let usedStore = store;

      if (hits.length === 0) {
        hits = await lookupBarcodeSuggestions(barcode);
        if (hits.length > 0) {
          const alt = hits[0];
          usedStore = {
            storeId: alt.storeId || store.storeId,
            name: alt.storeName || "Store",
          };
        }
      }

      if (hits.length === 0) {
        setSearch(barcode);
        setSearchItems([]);
        setScreen("search");
        setError(`No product found for barcode ${barcode}.`);
        return;
      }

      setStoreCatalogStoreId(usedStore.storeId);
      setStoreCatalogStoreName(usedStore.name);
      setSearch(hits[0].productName || barcode);

      if (hits.length === 1 || hits.every((h) => h.productId === hits[0].productId)) {
        const opened = await loadProduct(hits[0].productId, hits[0].storeId || usedStore.storeId);
        if (opened) {
          if (usedStore.storeId !== store.storeId) {
            setError(`Not at ${store.name} — opened from ${usedStore.name}.`);
          }
          return;
        }
      }

      // Multiple catalog rows — show search results for this barcode.
      const params = new URLSearchParams({
        q: barcode,
        page: "1",
        pageSize: String(PAGE_SIZE),
      });
      const res = await authedFetch(`/api/customer/search?${params}`, { method: "GET" });
      const body = await res.json().catch(() => ({}));
      const parsed = parsePagedOffers(body, []);
      setSearchItems(parsed.items);
      setSearchPage(parsed.page || 1);
      setSearchHasMore(parsed.hasNext);
      setScreen("search");
      if (parsed.items.length === 0) {
        // Suggest found it but search paging returned empty — open first hit anyway.
        await loadProduct(hits[0].productId, hits[0].storeId || usedStore.storeId);
      }
    } catch (err) {
      setError(describeCaughtError(err));
      setSearch(barcode);
      setScreen("search");
    } finally {
      setLoading(false);
    }
  }

  function onBarcodeScanned(value: string) {
    const code = value.replace(/\D/g, "");
    if (!code) return;
    setPendingScanBarcode(code);
    setScanStorePickerOpen(true);
    void loadScanNearbyStores();
  }

  function submitCatalogSearch() {
    setSearchSuggestions([]);
    setScreen("search", { forcePush: true });
    if (searchMode === "stores") {
      const q = storeSearch.trim();
      if (!q) {
        setError(null);
        setStoreSearchResults([]);
        void loadNearbyStores({ quiet: false, seedSuggestions: true });
        return;
      }
      void searchStores(q);
      return;
    }
    const term = search.trim();
    if (!term) {
      setError(null);
      return;
    }
    setSelectedCategory(null);
    void runSearch(1, false, term, null);
  }

  const categoryFilterScreen =
    screen === "home" || screen === "search" || screen === "storeCatalog" || screen === "storeDetails";
  const showingCategoryFilter = usingCategoryFilter && categoryFilterScreen;

  const currentList = useMemo(() => {
    const items = showingCategoryFilter
      ? categoryFilterItems
      : screen === "home"
        ? homeItems
        : screen === "deals"
          ? dealItems
          : screen === "imperfectSale"
            ? imperfectSaleItems
            : screen === "search"
              ? searchItems
              : screen === "storeCatalog" || screen === "storeDetails"
                ? storeCatalogItems
                : [];
    return groupCatalogOffers(items);
  }, [
    showingCategoryFilter,
    categoryFilterItems,
    screen,
    homeItems,
    dealItems,
    imperfectSaleItems,
    searchItems,
    storeCatalogItems,
  ]);

  const listHasMore = showingCategoryFilter
    ? categoryFilterHasMore
    : screen === "home"
      ? homeHasMore
      : screen === "deals"
        ? dealHasMore
        : screen === "imperfectSale"
          ? imperfectHasMore
          : screen === "search"
            ? searchHasMore
            : screen === "storeCatalog" || screen === "storeDetails"
              ? storeCatalogHasMore
              : false;
  const listPage = showingCategoryFilter
    ? categoryFilterPage
    : screen === "home"
      ? homePage
      : screen === "deals"
        ? dealPage
        : screen === "imperfectSale"
          ? imperfectPage
          : screen === "search"
            ? searchPage
            : screen === "storeCatalog" || screen === "storeDetails"
              ? storeCatalogPage
              : 1;

  function goBack() {
    if (scannerOpenRef.current) {
      setScannerOpen(false);
      return;
    }
    const prev = navStackRef.current;
    const top = prev[prev.length - 1];
    if (top === "home" || top === "login" || top === "register" || top === "forgot") {
      if (prev.length > 1) {
        applyStack([top]);
        syncWebHistory(top, "replace");
      }
      return;
    }
    if (prev.length <= 1) {
      if (top) {
        applyStack(["home"]);
        syncWebHistory("home", "replace");
      }
      return;
    }

    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.history.back();
      return;
    }

    applyStack(prev.slice(0, -1));
  }
  goBackRef.current = goBack;

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const onPopState = (event: PopStateEvent) => {
      if (skipPopstate.current) return;
      const state = event.state as { screen?: Screen; depth?: number } | null;
      const depth = state?.depth;
      const prev = navStackRef.current;
      if (typeof depth === "number" && depth >= 1 && depth < prev.length) {
        applyStack(prev.slice(0, depth));
        return;
      }
      if (state?.screen && prev[prev.length - 1] !== state.screen) {
        applyStack(depth && depth > prev.length ? [...prev, state.screen] : [state.screen]);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [applyStack]);

  const exitPromptOpenRef = useRef(false);
  const exitingAppRef = useRef(false);

  useEffect(() => {
    if (Platform.OS === "web") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      // Yes → exitApp() re-enters this handler on Android; let the native finish through.
      if (exitingAppRef.current) return false;
      if (scannerOpenRef.current) {
        goBackRef.current();
        return true;
      }
      const prev = navStackRef.current;
      const top = prev[prev.length - 1];
      if (top === "home") {
        if (prev.length > 1) applyStack(["home"]);
        if (exitPromptOpenRef.current) return true;
        exitPromptOpenRef.current = true;
        Alert.alert(
          "Exit app?",
          "Do you want to exit Inficart?",
          [
            {
              text: "No",
              style: "cancel",
              onPress: () => {
                exitPromptOpenRef.current = false;
              },
            },
            {
              text: "Yes",
              style: "destructive",
              onPress: () => {
                exitingAppRef.current = true;
                exitPromptOpenRef.current = false;
                // Let the Alert finish dismissing, then ask native to leave the task.
                setTimeout(() => {
                  BackHandler.exitApp();
                }, 60);
              },
            },
          ],
          {
            cancelable: true,
            onDismiss: () => {
              if (!exitingAppRef.current) exitPromptOpenRef.current = false;
            },
          }
        );
        return true;
      }
      if (top === "login" || top === "register" || top === "forgot") {
        if (prev.length > 1) applyStack([top]);
        return false;
      }
      const canLeave =
        prev.length > 1 ||
        (prev[0] && prev[0] !== "home" && prev[0] !== "login" && prev[0] !== "register" && prev[0] !== "forgot");
      if (!canLeave) return false;
      goBackRef.current();
      return true;
    });
    return () => sub.remove();
  }, [applyStack]);

  function openHome() {
    setStoreCatalogStoreId("");
    setStoreCatalogProductIds([]);
    setStoreSelectedCategory(null);
    setSearch("");
    setStoreSearch("");
    setSearchSuggestions([]);
    setSelectedCategory(null);
    setSearchItems([]);
    applyStack(["home"]);
    syncWebHistory("home", "replace");
  }

  const showAuth = screen === "login" || screen === "register" || screen === "forgot";
  const showBottomNav =
    !showAuth &&
    (NAV_SCREENS.includes(screen) ||
      screen === "storeDetails" ||
      screen === "storeCatalog" ||
      screen === "product" ||
      screen === "account" ||
      screen === "buyList" ||
      screen === "groups" ||
      screen === "group" ||
      screen === "groupJoin");

  const bestOffer =
    (selectedProductStoreId
      ? productDetails?.offers.find(
          (o) => o.storeId === selectedProductStoreId && o.availableQuantity > 0
        ) ?? productDetails?.offers.find((o) => o.storeId === selectedProductStoreId)
      : undefined) ??
    productDetails?.offers.find((o) => o.availableQuantity > 0) ??
    productDetails?.offers[0];

  const latestOfferActionsRef = useRef({
    loadProduct,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    watchStock,
    unwatchStock,
    openStoreDetails,
  });
  latestOfferActionsRef.current = {
    loadProduct,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    watchStock,
    unwatchStock,
    openStoreDetails,
  };

  const offerHandlers = useMemo<OfferFeedHandlers>(
    () => ({
      cartQtyForProduct: (productId) => cartQtyByProduct.get(stockWatchId(productId)) ?? 0,
      isWatching: (productId) => stockWatchProductIds.has(stockWatchId(productId)),
      onDetails: (productId, storeId) => void latestOfferActionsRef.current.loadProduct(productId, storeId),
      onAddCart: (productId, storeId, storeName) =>
        void latestOfferActionsRef.current.addToCart(productId, 1, storeId, storeName),
      onIncrease: (productId, maxQuantity) => {
        const qty = cartQtyByProduct.get(stockWatchId(productId)) ?? 0;
        if (qty >= maxQuantity) return;
        void latestOfferActionsRef.current.updateCartQuantity(productId, qty + 1);
      },
      onDecrease: (productId) => {
        const qty = cartQtyByProduct.get(stockWatchId(productId)) ?? 0;
        void latestOfferActionsRef.current.updateCartQuantity(productId, (qty || 1) - 1);
      },
      onRemove: (productId) => void latestOfferActionsRef.current.removeFromCart(productId),
      onToggleWatch: (productId) =>
        void (stockWatchProductIds.has(stockWatchId(productId))
          ? latestOfferActionsRef.current.unwatchStock(productId)
          : latestOfferActionsRef.current.watchStock(productId)),
      onOpenStore: (storeId) => void latestOfferActionsRef.current.openStoreDetails(storeId),
    }),
    [cartQtyByProduct, stockWatchProductIds]
  );

  function mergeCategoryOffers(pages: NormalizedOffer[][]) {
    const seen = new Set<string>();
    const merged: NormalizedOffer[] = [];
    for (const page of pages) {
      for (const offer of page) {
        const key = `${offer.productId}:${offer.storeId}:${offer.isDamaged ? "1" : "0"}`;
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(offer);
      }
    }
    return merged;
  }

  async function loadCategoryFilter(categories: string[], page = 1, append = false) {
    const selected = categories.map((category) => category.trim()).filter(Boolean);
    if (selected.length === 0) return;
    const gen = ++categoryFilterGen.current;
    const storeScope = screen === "storeCatalog" || screen === "storeDetails";
    const storeId = storeCatalogStoreId || selectedStore?.storeId || "";
    if (storeScope && !storeId) return;
    if (!append) setLoading(true);
    setError(null);
    try {
      const query = storeScope ? storeCatalogQuery.trim() : screen === "search" ? search.trim() : "";
      const pages = await Promise.all(
        selected.map(async (category) => {
          const params = new URLSearchParams({
            page: String(page),
            pageSize: String(PAGE_SIZE),
            category,
          });
          if (query) params.set("q", query);
          const path = storeScope
            ? `/api/customer/stores/${storeId}/products?${params.toString()}`
            : `/api/customer/search?${params.toString()}`;
          const res = await authedFetch(path, { method: "GET" }, true, 35000);
          const body = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(`Could not load ${category} (${res.status})`);
          return parsePagedOffers(body, []);
        })
      );
      if (gen !== categoryFilterGen.current) return;
      const merged = mergeCategoryOffers(pages.map((result) => result.items));
      setCategoryFilterItems((previous) => (append ? mergeCategoryOffers([previous, merged]) : merged));
      setCategoryFilterPage(page);
      setCategoryFilterHasMore(pages.some((result) => result.hasNext));
      setUsingCategoryFilter(true);
    } catch (err) {
      if (gen !== categoryFilterGen.current) return;
      setError(describeCaughtError(err));
    } finally {
      if (gen === categoryFilterGen.current && !append) setLoading(false);
    }
  }

  function applyCategoryFilter(categories: string[]) {
    const selected = categories.map((category) => category.trim()).filter(Boolean);
    categoryFilterRef.current = selected;
    const browseCategory =
      screen === "storeCatalog" || screen === "storeDetails"
        ? storeSelectedCategory
        : screen === "search"
          ? selectedCategory
          : null;
    const sameAsBrowse =
      Boolean(browseCategory) && selected.length === 1 && selected[0] === browseCategory;
    if (selected.length === 0 || sameAsBrowse) {
      categoryFilterGen.current += 1;
      setUsingCategoryFilter(false);
      setCategoryFilterItems([]);
      setCategoryFilterHasMore(false);
      setCategoryFilterPage(1);
      return;
    }
    void loadCategoryFilter(selected, 1, false);
  }

  function loadMoreList(_page?: number) {
    if (loading || loadingMoreRef.current || !listHasMore) return;
    // Home stays short until the shopper taps Show all.
    if (screen === "home" && !homeShowAllProducts && !showingCategoryFilter) return;
    const next = listPage + 1;
    loadingMoreRef.current = true;
    const done = () => {
      loadingMoreRef.current = false;
    };
    if (showingCategoryFilter) void loadCategoryFilter(categoryFilterRef.current, next, true).finally(done);
    else if (screen === "home") void loadHome(next, true).finally(done);
    else if (screen === "deals") void loadDeals(next, true).finally(done);
    else if (screen === "imperfectSale") void loadImperfectSale(next, true).finally(done);
    else if (screen === "storeCatalog" || screen === "storeDetails")
      void loadStoreCatalog(storeCatalogStoreId, storeCatalogProductIds, next, true).finally(done);
    else if (screen === "search") void runSearch(next, true).finally(done);
    else done();
  }

  function onFeedScroll(event: {
    nativeEvent: {
      layoutMeasurement: { height: number };
      contentOffset: { y: number };
      contentSize: { height: number };
    };
  }) {
    const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
    const current = navStackRef.current[navStackRef.current.length - 1] ?? screen;
    if (current !== "product") {
      scrollOffsetsRef.current[current] = contentOffset.y;
    }
    feedScroll.publish(contentOffset.y);
    if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 480) {
      loadMoreList();
    }
  }

  function onFeedContentSizeChange(_width: number, height: number) {
    const y = pendingRestoreYRef.current;
    if (y == null) return;
    if (height >= y + 80) {
      mainScrollRef.current?.scrollTo({ y, animated: false });
      feedScroll.publish(y);
    }
  }

  const productStoreSummaries = productDetails ? groupOffersByStore(productDetails.offers) : [];
  const availableAtSelectedStore = selectedProductStoreId
    ? productStoreSummaries.find((s) => s.storeId === selectedProductStoreId)?.quantity ?? 0
    : productStoreSummaries.reduce((sum, s) => sum + Math.max(0, s.quantity), 0);
  // Single source of truth with Availability rows — never show Add when qty is 0.
  const productOutOfStock =
    !productDetails ||
    productStoreSummaries.length === 0 ||
    availableAtSelectedStore <= 0 ||
    (bestOffer?.availableQuantity ?? 0) <= 0;
  const productCartQty = selectedProductId ? cartQtyByProduct.get(stockWatchId(selectedProductId)) ?? 0 : 0;
  const productStoreName =
    bestOffer?.storeName ||
    productStoreSummaries.find((s) => s.storeId === selectedProductStoreId)?.storeName ||
    storeCatalogStoreName ||
    undefined;
  const cartItemCount =
    shoppingGroupId && groupDetail?.groupId === shoppingGroupId
      ? groupDetail.openOrders.reduce(
          (sum, order) => sum + order.items.reduce((itemSum, item) => itemSum + Math.max(0, item.quantity), 0),
          0
        )
      : (cart?.items ?? []).reduce((sum, item) => sum + Math.max(0, item.quantity), 0);
  const productBestPrice = bestOffer
    ? bestOffer.discountPercent > 0
      ? bestOffer.discountedPrice
      : bestOffer.originalPrice || productDetails!.unitPrice
    : null;

  const insets = useSafeAreaInsets();
  const bottomClearance = showBottomNav ? 88 + Math.max(insets.bottom, 0) : 24 + Math.max(insets.bottom, 0);
  const showAppTopBar =
    !showAuth &&
    (navStack.length > 1 ||
      screen === "storeDetails" ||
      screen === "storeCatalog" ||
      (screen === "enquiries" && Boolean(enquiryProduct)));

  if (booting) {
    return (
      <View style={shared.phoneShellOuter}>
        <View style={shared.phoneShellInner}>
          <SafeAreaView style={shared.safe} edges={["top", "right", "left"]}>
            <AmbientBackground />
            <View style={shared.center}>
              <BrandLoading message="Starting Inficart…" />
            </View>
          </SafeAreaView>
        </View>
      </View>
    );
  }

  if (forceUpdate.blocking && forceUpdate.storeUrl) {
    return (
      <View style={shared.phoneShellOuter}>
        <View style={shared.phoneShellInner}>
          <ForceUpdateScreen storeUrl={forceUpdate.storeUrl} onRetry={() => void forceUpdate.recheck()} />
        </View>
      </View>
    );
  }

  return (
    <View style={shared.phoneShellOuter}>
      <View style={shared.phoneShellInner}>
    <SafeAreaView
      style={shared.safe}
      edges={showAppTopBar ? ["right", "left"] : ["top", "right", "left"]}
    >
      <StatusBar barStyle={showAppTopBar ? "light-content" : "dark-content"} />
      <AmbientBackground subtle={!showAuth} />
      <BarcodeScannerModal visible={scannerOpen} onClose={() => setScannerOpen(false)} onScanned={onBarcodeScanned} />
      <ScanStorePickerModal
        visible={scanStorePickerOpen}
        barcode={pendingScanBarcode}
        nearbyStores={scanNearbyStores}
        nearbyLoading={scanNearbyLoading}
        nearbyError={scanNearbyError}
        onClose={() => {
          setScanStorePickerOpen(false);
          setPendingScanBarcode("");
        }}
        onSelect={(store) => void resolveScannedBarcodeAtStore(store, pendingScanBarcode)}
        onSearchStores={searchStoresForScan}
      />
      <ErrorDialog message={error} onClose={() => setError(null)} />

      {showAppTopBar ? (
        <AppTopBar
          title={
            (screen === "storeCatalog" || screen === "storeDetails") && storeCatalogStoreName
              ? storeCatalogStoreName
              : screenTitle(screen)
          }
          subtitle={
            screen === "storeCatalog" || screen === "storeDetails"
              ? [
                  selectedStore?.city || selectedStore?.addressLine1,
                  selectedStore?.openStatus,
                ]
                  .filter(Boolean)
                  .join(" · ") || "Browsing this store"
              : CUSTOMER_APP_TAGLINE
          }
          onHome={openHome}
          onCart={() => void openCart()}
          onAccount={() => {
            if (!requireSignIn("open your account")) return;
            setScreen("account");
          }}
          cartCount={cartItemCount}
          cartActive={screen === "shoppingList"}
          accountActive={screen === "account"}
        />
      ) : null}

      {screen === "search" ? (
        <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.sm, backgroundColor: colors.bg }}>
          <CatalogSearchBar
            mode={searchMode}
            onModeChange={(mode) => {
              setSearchMode(mode);
              setSearchSuggestions([]);
              if (mode === "stores") {
                if (nearbyStores.length > 0) seedStoreSuggestions(nearbyStores);
                void loadNearbyStores({ quiet: true, seedSuggestions: true });
              }
            }}
            value={searchMode === "stores" ? storeSearch : search}
            onChangeText={searchMode === "stores" ? setStoreSearch : setSearch}
            onSubmit={submitCatalogSearch}
            onScan={() => {
              Keyboard.dismiss();
              setSearchMode("products");
              setSearchSuggestions([]);
              setScannerOpen(true);
            }}
            suggestions={
              searchMode === "products" && !search.trim()
                ? []
                : searchSuggestions
            }
            onSelectSuggestion={onSelectSuggestion}
            autoFocus={!selectedCategory}
          />
        </View>
      ) : null}

      {screen === "home" ? (
        <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.sm, backgroundColor: colors.bg }}>
          <HomeSearchBar
            search={search}
            onSubmitSearch={submitCatalogSearch}
            onHome={openHome}
            onScan={() => {
              Keyboard.dismiss();
              setSearchMode("products");
              setScannerOpen(true);
            }}
            onCart={() => void openCart()}
            onAccount={() => {
              if (!requireSignIn("open your account")) return;
              setScreen("account");
            }}
            cartCount={cartItemCount}
          />
        </View>
      ) : !showAuth && !showAppTopBar ? (
        <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.sm, backgroundColor: colors.bg }}>
          <TabBrandHeader
            title={screenTitle(screen)}
            onHome={openHome}
            onCart={() => void openCart()}
            onAccount={() => {
              if (!requireSignIn("open your account")) return;
              setScreen("account");
            }}
            cartCount={cartItemCount}
            cartActive={screen === "shoppingList"}
            accountActive={screen === "account"}
          />
        </View>
      ) : null}

      {shoppingGroupId && !showAuth ? (
        <View
          style={{
            paddingHorizontal: spacing.md,
            paddingVertical: 10,
            backgroundColor: colors.primaryDim,
            borderBottomWidth: 1,
            borderBottomColor: colors.borderAccent,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <Text style={{ ...typography.body, flex: 1, fontWeight: "700" }}>
            Shopping for {shoppingGroupName || "your Group Cart"}
          </Text>
          <Pressable
            onPress={() => {
              setShoppingGroupId(null);
              setShoppingGroupName("");
              setNotice("Shopping for your own cart again.");
            }}
            accessibilityRole="button"
            accessibilityLabel="Exit Group Cart shopping"
          >
            <Text style={{ ...typography.body, fontWeight: "700", color: colors.primaryMuted }}>Exit</Text>
          </Pressable>
        </View>
      ) : null}

      <FeedScrollProvider api={feedScroll}>
      <ScrollView
        ref={mainScrollRef}
        style={
          Platform.OS === "web"
            ? ({ flex: 1, backgroundColor: colors.bg, overscrollBehavior: "none" } as object)
            : { flex: 1, backgroundColor: colors.bg }
        }
        contentContainerStyle={
          showAuth
            ? [
                shared.authScroll,
                { paddingBottom: Math.max(32, 24 + insets.bottom) },
                keyboardOpen ? { justifyContent: "flex-start" as const } : null,
              ]
            : [shared.feedScroll, { paddingBottom: bottomClearance }]
        }
        onScroll={onFeedScroll}
        onContentSizeChange={onFeedContentSizeChange}
        scrollEventThrottle={48}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        bounces={showAuth}
        overScrollMode="never"
      >
        {showAuth ? (
          <AuthScreen
            screen={screen as AuthScreenName}
            email={isPlaceholderAppleEmail(email) ? "" : email}
            password={password}
            fullName={fullName}
            phoneNumber={phoneNumber}
            otp={registrationOtp}
            registrationOtpSent={registrationOtpSent}
            registrationAddPassword={registrationAddPassword}
            registrationLinkProvider={registrationLinkProvider}
            loading={loading}
            error={error}
            onEmailChange={(value) => {
              setEmail(value);
              if (registrationOtpSent) {
                setRegistrationOtpSent(false);
                setRegistrationAddPassword(false);
                setRegistrationOtp("");
              }
            }}
            onPasswordChange={setPassword}
            onFullNameChange={setFullName}
            onPhoneChange={setPhoneNumber}
            onOtpChange={setRegistrationOtp}
            onLogin={() => void login()}
            onRegister={() => void register()}
            onResendRegistrationOtp={() => void requestRegistrationOtp()}
            onForgotPassword={() => void forgotPassword()}
            onSwitchScreen={(next) => {
              setRegistrationOtp("");
              setRegistrationOtpSent(false);
              setRegistrationAddPassword(false);
              setScreen(next);
            }}
            onGoogleIdToken={(idToken) => void loginWithGoogle(idToken)}
            onAppleSignIn={(identityToken, fullName, email) => void loginWithApple(identityToken, fullName, email)}
            onContinueBrowsing={openHome}
          />
        ) : (
          <ScreenBody>
            {screen === "groups" ? (
              <GroupsScreen
                groups={groups}
                groupName={groupNameDraft}
                loading={loading}
                onGroupNameChange={setGroupNameDraft}
                onCreate={() => void createGroup()}
                onOpen={(groupId) => void openGroup(groupId)}
              />
            ) : null}
            {screen === "group" ? (
              <GroupDetailScreen
                group={groupDetail}
                shopping={shoppingGroupId === groupDetail?.groupId}
                inviteLink={groupDetail?.inviteToken ? groupInviteLink(groupDetail.inviteToken) : ""}
                loading={loading}
                onShop={() => {
                  if (!groupDetail) return;
                  setShoppingGroupId(groupDetail.groupId);
                  setShoppingGroupName(groupDetail.name);
                  setCheckoutGroupOrderId(null);
                  setNotice(`Shopping for ${groupDetail.name}. Add items from any store.`);
                  void refreshGroupQuiet(groupDetail.groupId);
                  setScreen("home");
                }}
                onStopShopping={() => {
                  setShoppingGroupId(null);
                  setShoppingGroupName("");
                  setNotice("Shopping for your own cart again.");
                }}
                onShare={() => {
                  if (!groupDetail?.inviteToken) return;
                  void Share.share({ message: groupInviteLink(groupDetail.inviteToken) });
                }}
                onCopy={() => {
                  if (!groupDetail?.inviteToken) return;
                  const link = groupInviteLink(groupDetail.inviteToken);
                  if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.clipboard) {
                    void navigator.clipboard.writeText(link).then(() => setNotice("Invite link copied."));
                  } else {
                    void Share.share({ message: link });
                  }
                }}
                onRotateInvite={() => groupDetail && void mutateGroup(`/api/customer/groups/${groupDetail.groupId}/invite/rotate`, "POST")}
                onToggleInvite={() =>
                  groupDetail &&
                  void mutateGroup(`/api/customer/groups/${groupDetail.groupId}/invite`, "PUT", {
                    enabled: !groupDetail.inviteEnabled,
                  })
                }
                onClose={() => groupDetail && void mutateGroup(`/api/customer/groups/${groupDetail.groupId}/close`, "POST")}
                onLeave={() => groupDetail && void mutateGroup(`/api/customer/groups/${groupDetail.groupId}/leave`, "POST")}
                onRemoveMember={(userId) =>
                  groupDetail && void mutateGroup(`/api/customer/groups/${groupDetail.groupId}/members/${userId}`, "DELETE")
                }
                onChangeQuantity={(itemId, quantity) =>
                  groupDetail &&
                  void mutateGroup(`/api/customer/groups/${groupDetail.groupId}/items/${itemId}`, "PUT", { quantity })
                }
                onCheckout={(groupOrderId) => void startGroupCheckout(groupOrderId)}
                onSetPayer={(groupOrderId, memberUserId) =>
                  groupDetail &&
                  void mutateGroup(`/api/customer/groups/${groupDetail.groupId}/orders/${groupOrderId}/payer`, "PUT", {
                    memberUserId,
                  })
                }
              />
            ) : null}
            {screen === "groupJoin" ? (
              <GroupJoinScreen
                preview={joinPreview}
                signedIn={Boolean(accessToken)}
                loading={loading}
                onJoin={() => void joinPendingGroup()}
                onSignIn={() => {
                  if (!accessToken) {
                    joinSignInRef.current = true;
                    setScreen("login");
                  } else if (pendingJoinToken) void openJoinInvite(pendingJoinToken);
                  else openHome();
                }}
                onOpenApp={
                  Platform.OS === "web" && pendingJoinToken
                    ? () => {
                        window.location.href = nativeGroupJoinUrl(pendingJoinToken);
                      }
                    : undefined
                }
                onDismiss={() => {
                  consumedJoinTokenRef.current = pendingJoinTokenRef.current;
                  setPendingJoinToken(null);
                  pendingJoinTokenRef.current = null;
                  joinSignInRef.current = false;
                  setJoinPreview(null);
                  openHome();
                }}
              />
            ) : null}
            {screen === "account" ? (
              <AccountScreen
                accountProfile={accountProfile}
                profileStatus={profileStatus}
                editingProfile={editingProfile}
                profileFullName={profileFullName}
                profilePhone={profilePhone}
                profileEmail={profileEmail}
                savedAddresses={savedAddresses}
                accountShowAddressForm={accountShowAddressForm}
                editingAddressId={editingAddressId}
                addressLabel={addressLabel}
                deliveryLine1={deliveryLine1}
                deliveryLine2={deliveryLine2}
                deliveryCity={deliveryCity}
                deliveryPostal={deliveryPostal}
                deliveryPhone={deliveryPhone}
                deliveryLat={deliveryLat}
                locatingDelivery={locatingDelivery}
                saveAddressAsDefault={saveAddressAsDefault}
                walletBalance={walletBalance}
                storeWalletBalances={storeWalletBalances}
                loading={loading}
                onRetryProfile={() => void loadProfile()}
                onProfileFullNameChange={setProfileFullName}
                onProfilePhoneChange={setProfilePhone}
                onProfileEmailChange={setProfileEmail}
                onStartEditProfile={() => setEditingProfile(true)}
                onCancelEditProfile={() => {
                  setEditingProfile(false);
                  if (accountProfile) {
                    setProfileFullName(accountProfile.fullName);
                    setProfilePhone(accountProfile.phoneNumber ?? "");
                    setProfileEmail(
                      accountProfile.email.toLowerCase().endsWith("@appleid.local")
                        ? ""
                        : accountProfile.email
                    );
                  }
                }}
                onSaveProfile={() => void saveProfile()}
                onStartEditAddress={(address) => startEditAddress(address, true)}
                onDeleteAddress={(addressId) => void deleteAddress(addressId)}
                onToggleAddressForm={() => {
                  if (accountShowAddressForm) {
                    setAccountShowAddressForm(false);
                    setEditingAddressId(null);
                  } else {
                    startNewAddress(true);
                  }
                }}
                onStartNewAddress={() => startNewAddress(true)}
                onAddressLabelChange={setAddressLabel}
                onDeliveryLine1Change={setDeliveryLine1}
                onDeliveryLine2Change={setDeliveryLine2}
                onDeliveryCityChange={setDeliveryCity}
                onDeliveryPostalChange={setDeliveryPostal}
                onDeliveryPhoneChange={setDeliveryPhone}
                onUseMyLocation={() => void useMyLocationForDelivery()}
                onToggleSaveAsDefault={() => setSaveAddressAsDefault((v) => !v)}
                onSaveAddress={() => void saveCurrentAddress()}
                notificationsEnabled={pushRegistered || hasRegisteredPushToken()}
                notificationsSetupNeeded={pushSetupNeeded && !(pushRegistered || hasRegisteredPushToken())}
                dealRemindersEnabled={accountProfile?.dealRemindersEnabled !== false}
                onToggleDealReminders={(enabled) => void saveDealReminders(enabled)}
                onOpenBuyList={() => setScreen("buyList")}
                onOpenGroups={() => void openGroups()}
                onOpenInquiries={() => void loadEnquiriesScreen()}
                onOpenNotificationSettings={() => void openAppSettings()}
                onLogout={() => void logout()}
                onDeleteAccount={confirmDeleteAccount}
              />
            ) : null}

            {screen === "home" ? (
              <HomeScreen
                search={search}
                banners={homeBanners}
                bannersLoading={bannersLoading}
                offers={currentList}
                dealTeasers={groupCatalogOffers(dealItems).slice(0, 10)}
                categories={categories}
                loading={loading}
                page={listPage}
                hasMore={listHasMore}
                showAllProducts={homeShowAllProducts || showingCategoryFilter}
                onFilterCategoriesChange={applyCategoryFilter}
                hideSearch
                onSearchChange={setSearch}
                onSubmitSearch={submitCatalogSearch}
                onScan={() => {
                  Keyboard.dismiss();
                  setSearchMode("products");
                  setScannerOpen(true);
                }}
                onBannerPress={onBannerPress}
                onOpenDeals={() => setScreen("deals")}
                onOpenCategory={(name) => openCategory(name)}
                onViewAllCategories={() => {
                  void loadCategories();
                  setScreen("categories");
                }}
                onShowAllProducts={() => setHomeShowAllProducts(true)}
                onPageChange={loadMoreList}
                offerHandlers={offerHandlers}
              />
            ) : null}

            {screen === "buyList" ? (
              <BuyListScreen
                request={(path, init) => authedFetch(path, init)}
                onShop={async (storeId, storeName) => {
                  const res = await authedFetch(`/api/customer/cart?storeId=${storeId}`, { method: "GET" });
                  const body = await res.json().catch(() => ({}));
                  if (res.ok) applyCartBody(body, storeId, storeName);
                  setCartStoreId(storeId);
                  setScreen("shoppingList");
                }}
              />
            ) : null}

            {screen === "categories" ? (
              <CategoriesScreen
                categories={mergeAllCategories(categories)}
                onOpenCategory={(name) => openCategory(name)}
              />
            ) : null}

            {screen === "deals" ? (
              <DealsScreen
                offers={currentList}
                loading={dealsLoading}
                page={listPage}
                hasMore={listHasMore}
                onPageChange={loadMoreList}
                offerHandlers={offerHandlers}
                onBrowseHome={() => setScreen("home")}
                onBrowseImperfect={() => setScreen("imperfectSale")}
              />
            ) : null}

            {screen === "storeCatalog" ? (
              <StoreCatalogScreen
                storeName={storeCatalogStoreName}
                linkedOnly={storeCatalogLinkedOnly}
                offers={currentList}
                loading={loading}
                page={listPage}
                hasMore={listHasMore}
                onPageChange={loadMoreList}
                offerHandlers={offerHandlers}
                activeCategory={storeSelectedCategory}
                onCategoriesChange={applyCategoryFilter}
                onClearCategory={clearStoreCategory}
              />
            ) : null}

            {screen === "imperfectSale" ? (
              <ImperfectSaleScreen
                offers={currentList}
                loading={loading}
                page={listPage}
                hasMore={listHasMore}
                onPageChange={loadMoreList}
                offerHandlers={offerHandlers}
                watchingImperfectSale={watchingImperfectSale}
                onToggleImperfectSaleWatch={() =>
                  void (watchingImperfectSale ? unwatchImperfectSale() : watchImperfectSale())
                }
              />
            ) : null}

            {screen === "search" ? (
              <SearchScreen
                searchMode={searchMode}
                search={search}
                storeSearch={storeSearch}
                searchOffers={currentList}
                loading={loading}
                hasMore={listHasMore}
                activeCategory={selectedCategory}
                storeSearchResults={storeSearchResults}
                nearbyStores={nearbyStores}
                suggestions={
                  searchMode === "products" && !search.trim()
                    ? []
                    : searchSuggestions
                }
                recentSearches={recentSearches}
                autoFocusSearch={!selectedCategory}
                hideSearchBar
                onModeChange={(mode) => {
                  setSearchMode(mode);
                  setSearchSuggestions([]);
                  if (mode === "stores") {
                    if (nearbyStores.length > 0) seedStoreSuggestions(nearbyStores);
                    void loadNearbyStores({ quiet: true, seedSuggestions: true });
                  }
                }}
                onSearchChange={setSearch}
                onStoreSearchChange={setStoreSearch}
                onSubmitSearch={submitCatalogSearch}
                onScan={() => {
                  Keyboard.dismiss();
                  setSearchMode("products");
                  setSearchSuggestions([]);
                  setScannerOpen(true);
                }}
                onSelectSuggestion={onSelectSuggestion}
                onRecentSearchPress={(term) => {
                  setSearchMode("products");
                  setSelectedCategory(null);
                  setSearch(term);
                  setScreen("search");
                  void runSearch(1, false, term, null);
                }}
                onClearRecentSearches={() => {
                  void clearRecentSearches().then(() => setRecentSearches([]));
                }}
                onOpenStore={(storeId) => void openStoreDetails(storeId)}
                page={listPage}
                onPageChange={loadMoreList}
                offerHandlers={offerHandlers}
                onCategoriesChange={applyCategoryFilter}
                onClearCategory={() => {
                  setSelectedCategory(null);
                  setSearch("");
                  setSearchItems([]);
                  applyCategoryFilter([]);
                  goBack();
                }}
              />
            ) : null}

            {screen === "storeDetails" && selectedStore ? (
              <StoreDetailsScreen
                store={selectedStore}
                tab={storeTab}
                onTabChange={setStoreTab}
                storeSearch={storeCatalogQuery}
                onStoreSearchChange={setStoreCatalogQuery}
                onSubmitStoreSearch={(term) => submitStoreCatalogSearch(term)}
                suggestions={searchSuggestions}
                onSelectSuggestion={onSelectStoreSuggestion}
                offers={currentList}
                loading={loading}
                page={listPage}
                hasMore={listHasMore}
                onPageChange={loadMoreList}
                offerHandlers={offerHandlers}
                activeCategory={storeSelectedCategory}
                onCategoriesChange={applyCategoryFilter}
                onClearCategory={clearStoreCategory}
                banners={storeBanners}
                onPressBanner={onStoreBannerPress}
              />
            ) : null}

            {screen === "product" && productDetails && selectedProductId ? (
              <ProductScreen
                productName={productDetails.productName}
                category={productDetails.category}
                description={productDetails.description}
                imageUrl={productDetails.imageUrl || bestOffer?.imageUrl}
                barcode={productDetails.barcode}
                sku={productDetails.sku}
                unitPrice={
                  bestOffer && bestOffer.discountPercent > 0 && bestOffer.originalPrice > 0
                    ? bestOffer.originalPrice
                    : productDetails.unitPrice
                }
                nutritionSummary={productDetails.nutritionSummary}
                storeName={productStoreName}
                storeId={selectedProductStoreId || bestOffer?.storeId}
                storeSummaries={productStoreSummaries}
                outOfStock={productOutOfStock}
                bestPrice={productBestPrice}
                bestDiscountPercent={bestOffer?.discountPercent ?? 0}
                showStrikethrough={(bestOffer?.discountPercent ?? 0) > 0}
                productCartQty={productCartQty}
                maxCartQuantity={bestOffer?.availableQuantity}
                watching={stockWatchProductIds.has(stockWatchId(selectedProductId))}
                loading={loading}
                onToggleWatch={() =>
                  void (stockWatchProductIds.has(stockWatchId(selectedProductId))
                    ? unwatchStock(selectedProductId)
                    : watchStock(selectedProductId))
                }
                onAddToCart={() =>
                  void addToCart(
                    selectedProductId,
                    1,
                    selectedProductStoreId || bestOffer?.storeId,
                    productStoreName || bestOffer?.storeName
                  )
                }
                onIncrease={() => {
                  if (productCartQty >= (bestOffer?.availableQuantity ?? productCartQty)) return;
                  void updateCartQuantity(selectedProductId, productCartQty + 1);
                }}
                onDecrease={() => void updateCartQuantity(selectedProductId, productCartQty - 1)}
                onRemove={() => void removeFromCart(selectedProductId)}
                onEnquire={() => void enquireAboutProduct()}
                onOpenStore={(storeId) => void openStoreDetails(storeId)}
              />
            ) : null}

            {screen === "shoppingList" ? (
              <CartScreen
                cart={cart}
                fulfillmentOptions={fulfillmentOptions}
                fulfillmentType={fulfillmentType}
                paymentMethod={paymentMethod}
                pickupDate={pickupDate}
                pickupTime={pickupTime}
                pickupNotes={pickupNotes}
                storeTodayHours={storeTodayHours}
                storeWeeklyHours={storePickupHours}
                allowBrandSubstitution={allowBrandSubstitution}
                savedAddresses={savedAddresses}
                selectedAddressId={selectedAddressId}
                showAddressForm={showAddressForm}
                editingAddressId={editingAddressId}
                addressLabel={addressLabel}
                deliveryLine1={deliveryLine1}
                deliveryLine2={deliveryLine2}
                deliveryCity={deliveryCity}
                deliveryPostal={deliveryPostal}
                deliveryPhone={deliveryPhone}
                deliveryLat={deliveryLat}
                deliveryLng={deliveryLng}
                locatingDelivery={locatingDelivery}
                saveAddressAsDefault={saveAddressAsDefault}
                deliveryDescription={deliveryDescription}
                deliveryPreference={deliveryPreference}
                deliveryPreferenceNote={deliveryPreferenceNote}
                walletBalance={walletBalance}
                useWalletCredit={useWalletCredit}
                loading={loading}
                fulfillmentLoadError={fulfillmentLoadError}
                onRetryFulfillment={() => {
                  if (!cartStoreId) return;
                  void loadFulfillmentOptions(cartStoreId, {
                    lat: deliveryLat,
                    lng: deliveryLng,
                    preserveSelection: true,
                  });
                }}
                onFulfillmentChange={(type, pm) => {
                  setFulfillmentType(type);
                  setPaymentMethod(pm);
                }}
                onDeliveryPreferenceChange={setDeliveryPreference}
                onDeliveryPreferenceNoteChange={setDeliveryPreferenceNote}
                onPickupDateChange={(v) => {
                  setError(null);
                  setPickupDate(v);
                  // If user picks today and the default/current time is already past, bump forward.
                  const now = new Date();
                  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
                  if (v === today) {
                    const planned = new Date(`${v}T${pickupTime}:00`);
                    if (!Number.isNaN(planned.getTime()) && planned.getTime() <= now.getTime() + 5 * 60 * 1000) {
                      const bump = new Date(now.getTime() + 30 * 60 * 1000);
                      bump.setSeconds(0, 0);
                      setPickupTime(
                        `${String(bump.getHours()).padStart(2, "0")}:${String(bump.getMinutes()).padStart(2, "0")}`
                      );
                    }
                  }
                }}
                onPickupTimeChange={(v) => {
                  setError(null);
                  setPickupTime(v);
                }}
                onPickupNotesChange={setPickupNotes}
                onToggleBrandSubstitution={() => setAllowBrandSubstitution((v) => !v)}
                onApplyAddress={applyAddressToForm}
                onStartEditAddress={startEditAddress}
                onDeleteAddress={(addressId) => void deleteAddress(addressId)}
                onToggleAddressForm={() => {
                  if (showAddressForm) {
                    setShowAddressForm(false);
                    setEditingAddressId(null);
                  } else {
                    startNewAddress();
                  }
                }}
                onStartNewAddress={startNewAddress}
                onAddressLabelChange={setAddressLabel}
                onDeliveryLine1Change={(v) => {
                  clearDeliveryCoordinates();
                  setDeliveryLine1(v);
                }}
                onDeliveryLine2Change={(v) => {
                  clearDeliveryCoordinates();
                  setDeliveryLine2(v);
                }}
                onDeliveryCityChange={(v) => {
                  clearDeliveryCoordinates();
                  setDeliveryCity(v);
                }}
                onDeliveryPostalChange={(v) => {
                  clearDeliveryCoordinates();
                  setDeliveryPostal(v);
                }}
                onDeliveryPhoneChange={setDeliveryPhone}
                onUseMyLocation={() => void useMyLocationForDelivery()}
                onLocateDeliveryAddress={() => void locateDeliveryAddress()}
                onToggleSaveAsDefault={() => setSaveAddressAsDefault((v) => !v)}
                onSaveAddress={() => void saveCurrentAddress()}
                onPaymentMethodChange={setPaymentMethod}
                onToggleWalletCredit={() => setUseWalletCredit((v) => !v)}
                onUpdateQuantity={(productId, quantity) => void updateCartQuantity(productId, quantity)}
                onRemoveFromCart={(productId) => void removeFromCart(productId)}
                onPlaceOrder={() => void placeOrder()}
                onBrowseDeals={() => setScreen("deals")}
                checkoutError={error}
                suggestions={checkoutSuggestionOffers}
                suggestionsLoading={checkoutSuggestionsLoading}
                suggestionHandlers={offerHandlers}
                itemsLocked={Boolean(checkoutGroupOrderId)}
                groupCheckoutNote={
                  checkoutGroupOrderId
                    ? "Group Cart checkout. Only the host or the chosen payer can pay, and only one payment can succeed."
                    : null
                }
              />
            ) : null}

            {screen === "enquiries" ? (
              <EnquiryScreen
                enquiryProduct={enquiryProduct}
                enquiryStores={enquiryStores}
                enquiryStoreId={enquiryStoreId}
                enquirySubject={enquirySubject}
                enquiryMessage={enquiryMessage}
                myEnquiries={myEnquiries}
                loading={loading}
                onStoreSelect={setEnquiryStoreId}
                onSubjectChange={setEnquirySubject}
                onMessageChange={setEnquiryMessage}
                onSubmit={() => void submitEnquiry()}
                onFollowUp={(enquiryId, message) => void followUpEnquiry(enquiryId, message)}
              />
            ) : null}

            {screen === "scheduleConfirm" && lastOrder ? (
              <ScheduleConfirmScreen
                order={lastOrder}
                loading={loading}
                onPayOrder={(orderId) => void payForOrder(orderId)}
                onCancelOrder={(orderId) => void cancelOrder(orderId)}
                onOpenOrderDetails={(orderId) => void openOrderDetails(orderId)}
                onBrowseDeals={() => setScreen("deals")}
              />
            ) : null}

            {screen === "payOrder" && lastOrder ? (
              <PayOrderScreen
                order={lastOrder}
                customerEmail={email.trim() || undefined}
                authedFetch={authedFetch}
                onPaid={() => {
                  void syncOrderPaymentStatus(lastOrder.orderId);
                }}
                onCancel={() => {
                  void (async () => {
                    setError(null);
                    if (lastOrder.paymentRequired && lastOrder.paymentStatus !== 2) {
                      await authedFetch(`/api/customer/orders/${lastOrder.orderId}/cancel`, { method: "POST" }).catch(
                        () => undefined
                      );
                    }
                    const groupOrderId = checkoutGroupOrderIdRef.current;
                    if (groupOrderId) {
                      setCheckoutGroupOrderId(null);
                      checkoutGroupOrderIdRef.current = null;
                      await restorePersonalCartAfterGroupCheckout();
                      setError("Payment cancelled. The items are still in the Group Cart.");
                      if (groupDetail?.groupId) await openGroup(groupDetail.groupId);
                      else await openGroups();
                      return;
                    }
                    const storeId = cartStoreId || cart?.storeId || lastOrder.storeId;
                    if (storeId) {
                      const cartRes = await authedFetch(`/api/customer/cart?storeId=${storeId}`, { method: "GET" });
                      if (cartRes.ok) applyCartBody(await cartRes.json().catch(() => ({})));
                    }
                    setNotice("Payment cancelled. Your items are still in the cart.");
                    setScreen("shoppingList");
                  })();
                }}
              />
            ) : null}

            {screen === "orderDetails" && lastOrder ? (
              <OrderDetailsScreen
                order={lastOrder}
                loading={loading}
                initialReturnOpen={openReturnOnDetails}
                onPayOrder={(orderId) => void payForOrder(orderId)}
                onCancelOrder={(orderId) => void cancelOrder(orderId)}
                onRequestReturn={(orderId, opts) => void requestReturn(orderId, opts)}
                onShowAllOrders={() => {
                  setOpenReturnOnDetails(false);
                  void loadMyOrders();
                }}
              />
            ) : null}

            {screen === "pickupVisits" ? (
              <PickupVisitsScreen
                orders={myOrders}
                loading={loading}
                spentTotal={spentSummary?.total ?? null}
                spentOrderCount={spentSummary?.count ?? null}
                onPeriodChange={(period) => void loadSpending(period)}
                onOpenOrderDetails={(orderId, opts) => void openOrderDetails(orderId, opts)}
                onPayOrder={(orderId) => void payForOrder(orderId)}
                onCancelOrder={(orderId) => void cancelOrder(orderId)}
              />
            ) : null}
          </ScreenBody>
        )}
        {!showAuth ? <HelpSupport /> : null}
      </ScrollView>
      </FeedScrollProvider>

      {!showAuth ? (
        <View
          style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 16, zIndex: 40 }}
          {...edgeSwipe.panHandlers}
        />
      ) : null}

      {showBottomNav ? (
        <BottomNav
          active={bottomNavTab(screen)}
          onHome={openHome}
          onDeals={() => setScreen("deals")}
          onImperfect={() => setScreen("imperfectSale")}
          onList={() => {
            if (!requireSignIn("use your shopping list")) return;
            setScreen("buyList");
          }}
          onGroups={() => void openGroups()}
          onOrders={() => void loadMyOrders()}
        />
      ) : null}
    </SafeAreaView>
      </View>
    </View>
  );
}
