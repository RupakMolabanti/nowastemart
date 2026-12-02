import AsyncStorage from "@react-native-async-storage/async-storage";
import type { PromoBannerItem } from "../components/PromoBannerCarousel";
import type { NormalizedOffer } from "./normalize";

const KEY = "homeFeedCache.v1";
/** Keep disk cache for 24h; always refresh in the background when Home opens. */
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export type HomeCategoryCache = {
  name: string;
  offerCount: number;
};

export type HomeFeedCache = {
  savedAt: number;
  homeItems: NormalizedOffer[];
  homePage: number;
  homeHasMore: boolean;
  banners: PromoBannerItem[];
  categories: HomeCategoryCache[];
  dealItems: NormalizedOffer[];
  dealPage: number;
  dealHasMore: boolean;
};

function isOffer(value: unknown): value is NormalizedOffer {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.productId === "string" && typeof row.storeId === "string";
}

function isBanner(value: unknown): value is PromoBannerItem {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.bannerId === "string" && typeof row.imageUrl === "string";
}

function isCategory(value: unknown): value is HomeCategoryCache {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.name === "string";
}

export async function loadHomeFeedCache(): Promise<HomeFeedCache | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<HomeFeedCache>;
    if (!parsed || typeof parsed !== "object") return null;
    if (typeof parsed.savedAt !== "number") return null;
    if (Date.now() - parsed.savedAt > MAX_AGE_MS) return null;

    const homeItems = Array.isArray(parsed.homeItems) ? parsed.homeItems.filter(isOffer) : [];
    const banners = Array.isArray(parsed.banners) ? parsed.banners.filter(isBanner) : [];
    const categories = Array.isArray(parsed.categories) ? parsed.categories.filter(isCategory) : [];
    const dealItems = Array.isArray(parsed.dealItems) ? parsed.dealItems.filter(isOffer) : [];

    if (homeItems.length === 0 && banners.length === 0 && categories.length === 0 && dealItems.length === 0) {
      return null;
    }

    return {
      savedAt: parsed.savedAt,
      homeItems,
      homePage: typeof parsed.homePage === "number" && parsed.homePage > 0 ? parsed.homePage : 1,
      homeHasMore: Boolean(parsed.homeHasMore),
      banners,
      categories: categories.map((c) => ({
        name: c.name,
        offerCount: typeof c.offerCount === "number" ? c.offerCount : 0,
      })),
      dealItems,
      dealPage: typeof parsed.dealPage === "number" && parsed.dealPage > 0 ? parsed.dealPage : 1,
      dealHasMore: Boolean(parsed.dealHasMore),
    };
  } catch {
    return null;
  }
}

async function readRawHomeFeedCache(): Promise<HomeFeedCache | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as HomeFeedCache;
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function saveHomeFeedCache(
  patch: Partial<Omit<HomeFeedCache, "savedAt">>
): Promise<void> {
  try {
    const existing = (await readRawHomeFeedCache()) ?? {
      savedAt: 0,
      homeItems: [],
      homePage: 1,
      homeHasMore: false,
      banners: [],
      categories: [],
      dealItems: [],
      dealPage: 1,
      dealHasMore: false,
    };
    const next: HomeFeedCache = {
      ...existing,
      ...patch,
      savedAt: Date.now(),
    };
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Cache write failures should never block browsing.
  }
}

export async function clearHomeFeedCache(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
