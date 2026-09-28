import type { ComponentProps } from "react";
import type { Ionicons } from "@expo/vector-icons";

export type CategoryIconName = ComponentProps<typeof Ionicons>["name"];

const DEFAULT_ICON: CategoryIconName = "basket-outline";

/** Soft pastel tile backgrounds, cycled by index. */
export const CATEGORY_TILE_TONES = [
  "#EEF5FF",
  "#F3F0FF",
  "#FFECEC",
  "#EEFBF3",
  "#FFF5F0",
  "#F0FBFF",
  "#FFF8E7",
  "#F5F0FF",
] as const;

/** Per-department tint so tiles feel specific without wrong stock photos. */
const PARENT_TONES: Record<string, string> = {
  Rice: "#FFF4E0",
  "Lentils & Pulses": "#F3E8D8",
  "Atta & Flour": "#F8EDE0",
  "Spices & Masala": "#FFE8D6",
  General: "#F1F5F9",
  "Dry Fruits & Nuts": "#FDEBD0",
  "Snacks & Namkeen": "#FFF0E0",
  "Biscuits & Cookies": "#F8E8D8",
  "Ready to Eat": "#FFEFE3",
  Beverages: "#E8F4FF",
  "Dairy & Eggs": "#F3F8FF",
  "Fresh Fruits & Vegetables": "#EAF8E8",
  "Frozen Foods": "#E8F7FB",
  "Sweets & Bakery": "#FFF0F5",
  "Personal Care": "#F3EEFF",
  Household: "#EAF6F0",
  "Pooja Items": "#FFF5E6",
  Other: "#F1F5F9",
};

const PARENT_ICONS: Record<string, CategoryIconName> = {
  Rice: "nutrition-outline",
  "Lentils & Pulses": "leaf-outline",
  "Atta & Flour": "cafe-outline",
  "Spices & Masala": "flame-outline",
  General: "grid-outline",
  "Dry Fruits & Nuts": "nutrition-outline",
  "Snacks & Namkeen": "fast-food-outline",
  "Biscuits & Cookies": "cafe-outline",
  "Ready to Eat": "restaurant-outline",
  Beverages: "water-outline",
  "Dairy & Eggs": "egg-outline",
  "Fresh Fruits & Vegetables": "leaf-outline",
  "Frozen Foods": "snow-outline",
  "Sweets & Bakery": "ice-cream-outline",
  "Personal Care": "body-outline",
  Household: "home-outline",
  "Pooja Items": "flame-outline",
  Other: "ellipse-outline",
};

/** Full taxonomy parent list for the View all screen (Other last). */
export const ALL_CATEGORY_PARENTS: string[] = [
  ...Object.keys(PARENT_ICONS).filter((n) => n !== "Other" && n !== "General"),
  "General",
  "Other",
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

export function titleToneForIndex(index: number): string {
  return CATEGORY_TILE_TONES[index % CATEGORY_TILE_TONES.length];
}

export function shortCategoryLabel(parentName: string): string {
  const name = parentName.trim();
  if (name.length <= 14) return name;
  const beforeAmp = name.split(" & ")[0]?.trim();
  if (beforeAmp && beforeAmp.length >= 4 && beforeAmp.length < name.length) return beforeAmp;
  return name;
}

/** Merge stocked API rows with the full taxonomy so View all is complete. */
export function mergeAllCategories(
  stocked: { name: string; offerCount: number }[]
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