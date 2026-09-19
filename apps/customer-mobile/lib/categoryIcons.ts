import type { ComponentProps } from "react";
import type { Ionicons } from "@expo/vector-icons";

export type CategoryIconName = ComponentProps<typeof Ionicons>["name"];

const DEFAULT_ICON: CategoryIconName = "basket-outline";

/** Parent department name → Ionicons glyph for Shop by category tiles. */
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

export function iconForCategory(parentName: string): CategoryIconName {
  const key = parentName.trim();
  if (!key) return DEFAULT_ICON;
  if (PARENT_ICONS[key]) return PARENT_ICONS[key];
  const hit = Object.entries(PARENT_ICONS).find(
    ([name]) => name.toLowerCase() === key.toLowerCase(),
  );
  return hit?.[1] ?? DEFAULT_ICON;
}

/** Shorten long department labels for 4-column tiles. */
export function shortCategoryLabel(parentName: string): string {
  const name = parentName.trim();
  if (name.length <= 16) return name;
  const beforeAmp = name.split(" & ")[0]?.trim();
  if (beforeAmp && beforeAmp.length >= 4 && beforeAmp.length < name.length) return beforeAmp;
  return name;
}