import type { ImageSource } from "expo-image";

type CategoryImage = NonNullable<ImageSource["source"]>;

/** Photo tiles for taxonomy parents. Missing keys keep the icon fallback. */
const PARENT_IMAGES: Record<string, CategoryImage> = {
  Rice: require("../assets/categories/rice.jpg"),
  "Lentils & Pulses": require("../assets/categories/lentils.jpg"),
  "Atta & Flour": require("../assets/categories/atta-flour.jpg"),
  "Spices & Masala": require("../assets/categories/spices.jpg"),
  "Snacks & Namkeen": require("../assets/categories/snacks.jpg"),
  "Biscuits & Cookies": require("../assets/categories/biscuits.jpg"),
  "Ready to Eat": require("../assets/categories/ready-to-eat.jpg"),
  Beverages: require("../assets/categories/beverages.jpg"),
  "Dairy & Eggs": require("../assets/categories/dairy-eggs.jpg"),
  "Fresh Fruits & Vegetables": require("../assets/categories/fruits-vegetables.jpg"),
  "Frozen Foods": require("../assets/categories/frozen-foods.jpg"),
  "Dry Fruits & Nuts": require("../assets/categories/dry-fruits.jpg"),
  "Sweets & Bakery": require("../assets/categories/sweets-bakery.jpg"),
  "Personal Care": require("../assets/categories/personal-care.jpg"),
  Household: require("../assets/categories/household.jpg"),
  "Pooja Items": require("../assets/categories/pooja-items.jpg"),
  General: require("../assets/categories/general.jpg"),
};

/** Short labels from the photo pack → canonical parent names. */
const ALIASES: Record<string, string> = {
  rice: "Rice",
  lentils: "Lentils & Pulses",
  "atta & flour": "Atta & Flour",
  "atta and flour": "Atta & Flour",
  spices: "Spices & Masala",
  snacks: "Snacks & Namkeen",
  biscuits: "Biscuits & Cookies",
  "ready to eat": "Ready to Eat",
  beverages: "Beverages",
  "dairy & eggs": "Dairy & Eggs",
  "dairy and eggs": "Dairy & Eggs",
  "fruits & vegetables": "Fresh Fruits & Vegetables",
  "fruits and vegetables": "Fresh Fruits & Vegetables",
  "frozen foods": "Frozen Foods",
  "dry fruits": "Dry Fruits & Nuts",
  "sweets & bakery": "Sweets & Bakery",
  "sweets and bakery": "Sweets & Bakery",
  "personal care": "Personal Care",
  household: "Household",
  "pooja items": "Pooja Items",
  pooja: "Pooja Items",
  general: "General",
  pickles: "Pickles, Chutneys & Sauces",
  "pickles, chutneys & sauces": "Pickles, Chutneys & Sauces",
  oils: "Cooking Oils & Ghee",
  "cooking oils & ghee": "Cooking Oils & Ghee",
  noodles: "Noodles, Pasta & Vermicelli",
  "noodles, pasta & vermicelli": "Noodles, Pasta & Vermicelli",
  papad: "Papad, Fryums & Pani Puri",
  "papad, fryums & pani puri": "Papad, Fryums & Pani Puri",
  breakfast: "Breakfast & Cereals",
  "breakfast & cereals": "Breakfast & Cereals",
};

function resolveParentKey(parentName: string): string | null {
  const raw = parentName.trim();
  if (!raw) return null;
  // "Beverages / Tea & Coffee" → resolve from parent segment
  const slash = raw.indexOf(" / ");
  const key = slash > 0 ? raw.slice(0, slash).trim() : raw;
  if (PARENT_IMAGES[key]) return key;
  const lower = key.toLowerCase();
  if (ALIASES[lower]) return ALIASES[lower];
  const hit = Object.keys(PARENT_IMAGES).find((name) => name.toLowerCase() === lower);
  return hit ?? null;
}

export function imageForCategory(parentName: string): CategoryImage | null {
  const key = resolveParentKey(parentName);
  if (!key) return null;
  return PARENT_IMAGES[key] ?? null;
}