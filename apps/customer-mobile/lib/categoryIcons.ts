import type { ComponentProps } from "react";
import type { Ionicons } from "@expo/vector-icons";

export type CategoryIconName = ComponentProps<typeof Ionicons>["name"];

const DEFAULT_ICON: CategoryIconName = "basket-outline";

/** Soft pastel tile backgrounds, cycled by index. */
export const CATEGORY_TILE_TONES = [
  "#EEF5FF",
  "#F3F0FF",
  "#FFF4EC",
  "#EEFBF3",
  "#FFF0F3",
  "#F5F7FA",
  "#F0FBFF",
  "#FFF8E8",
] as const;

/** Per-department tint so tiles feel specific without wrong stock photos. */
const PARENT_TONES: Record<string, string> = {
  "Grocery & Staples": "#FFF4E5",
  "Snacks & Namkeen": "#FFF0E8",
  "Biscuits & Bakery": "#F8EFE6",
  "Instant Food & Ready to Eat": "#FFF3E0",
  Beverages: "#E8F4FF",
  "Dairy & Eggs": "#F3F8FF",
  "Fresh Fruits & Vegetables": "#EAF8EF",
  "Frozen Foods": "#E8F7FB",
  "Sweets & Desserts": "#FFF0F5",
  "Personal Care": "#F3EEFF",
  "Household Cleaning": "#EAF6FF",
  "Home & Kitchen": "#F5F0EA",
  "Baby Care": "#FFF0F3",
  "Pet Care": "#FFF6E8",
  "Pooja & Religious": "#FFF5E6",
  "Beauty & Cosmetics": "#FCEEF5",
  "Electronics & Accessories": "#EEF2F7",
  "Stationery & Books": "#F3F0E8",
  "Clothing & Lifestyle": "#F0F4FA",
  "Health & Wellness": "#EAF7F2",
  "Household Essentials": "#F2F4F7",
  General: "#F1F5F9",
};

const PARENT_ICONS: Record<string, CategoryIconName> = {
  "Grocery & Staples": "nutrition-outline",
  "Snacks & Namkeen": "fast-food-outline",
  "Biscuits & Bakery": "cafe-outline",
  "Instant Food & Ready to Eat": "restaurant-outline",
  Beverages: "water-outline",
  "Dairy & Eggs": "egg-outline",
  "Fresh Fruits & Vegetables": "leaf-outline",
  "Frozen Foods": "snow-outline",
  "Sweets & Desserts": "ice-cream-outline",
  "Personal Care": "body-outline",
  "Household Cleaning": "sparkles-outline",
  "Home & Kitchen": "home-outline",
  "Baby Care": "happy-outline",
  "Pet Care": "paw-outline",
  "Pooja & Religious": "flame-outline",
  "Beauty & Cosmetics": "color-palette-outline",
  "Electronics & Accessories": "phone-portrait-outline",
  "Stationery & Books": "book-outline",
  "Clothing & Lifestyle": "shirt-outline",
  "Health & Wellness": "medkit-outline",
  "Household Essentials": "construct-outline",
  General: "grid-outline",
};

/** Full taxonomy parent list for the View all screen (General last). */
export const ALL_CATEGORY_PARENTS: string[] = [
  ...Object.keys(PARENT_ICONS).filter((n) => n !== "General"),
  "General",
];

function lookupKey(parentName: string): string | null {
  const key = parentName.trim();
  if (!key) return null;
  if (PARENT_ICONS[key] || PARENT_TONES[key]) return key;
  const hit = Object.keys(PARENT_ICONS).find((name) => name.toLowerCase() === key.toLowerCase());
  return hit ?? null;
}

export function iconForCategory(parentName: string): CategoryIconName {
  const key = lookupKey(parentName);
  if (key && PARENT_ICONS[key]) return PARENT_ICONS[key];
  return DEFAULT_ICON;
}

export function toneForCategory(parentName: string, index = 0): string {
  const key = lookupKey(parentName);
  if (key && PARENT_TONES[key]) return PARENT_TONES[key];
  return CATEGORY_TILE_TONES[index % CATEGORY_TILE_TONES.length];
}

export function tileToneForIndex(index: number): string {
  return CATEGORY_TILE_TONES[index % CATEGORY_TILE_TONES.length];
}

export function shortCategoryLabel(parentName: string): string {
  const name = parentName.trim();
  if (name.length <= 18) return name;
  const beforeAmp = name.split(" & ")[0]?.trim();
  if (beforeAmp && beforeAmp.length >= 4 && beforeAmp.length < name.length) return beforeAmp;
  return name;
}

/** Merge stocked API rows with the full taxonomy so View all is complete. */
export function mergeAllCategories(
  stocked: { name: string; offerCount: number }[],
): { name: string; offerCount: number }[] {
  const counts = new Map<string, number>();
  for (const row of stocked) {
    const key = lookupKey(row.name) ?? row.name.trim();
    counts.set(key.toLowerCase(), (counts.get(key.toLowerCase()) ?? 0) + row.offerCount);
  }
  return ALL_CATEGORY_PARENTS.map((name) => ({
    name,
    offerCount: counts.get(name.toLowerCase()) ?? 0,
  }));
}