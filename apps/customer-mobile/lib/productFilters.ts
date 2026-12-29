export type ProductSortBy = "featured" | "priceAsc" | "priceDesc" | "nameAsc" | "discountDesc";

export type ProductFilterState = {
  categories: string[];
  sortBy: ProductSortBy;
  minPrice: string;
  maxPrice: string;
};

export const DEFAULT_PRODUCT_FILTERS: ProductFilterState = {
  categories: [],
  sortBy: "featured",
  minPrice: "",
  maxPrice: "",
};

export type FilterableOffer = {
  productName: string;
  category?: string;
  discountPercent: number;
  originalPrice: number;
  discountedPrice: number;
};

export function offerUnitPrice(offer: FilterableOffer) {
  return offer.discountPercent > 0 ? offer.discountedPrice : offer.originalPrice;
}

const DEPARTMENTS = new Set([
  "rice",
  "lentils & pulses",
  "atta & flour",
  "spices & masala",
  "general",
  "dry fruits & nuts",
  "snacks & namkeen",
  "biscuits & cookies",
  "ready to eat",
  "beverages",
  "dairy & eggs",
  "fresh fruits & vegetables",
  "frozen foods",
  "sweets & bakery",
  "personal care",
  "household",
  "pooja items",
  "pickles, chutneys & sauces",
  "cooking oils & ghee",
  "noodles, pasta & vermicelli",
  "papad, fryums & pani puri",
  "breakfast & cereals",
]);

const CANONICAL: Record<string, string> = {
  rice: "Rice",
  "lentils & pulses": "Lentils & Pulses",
  "atta & flour": "Atta & Flour",
  "spices & masala": "Spices & Masala",
  general: "General",
  "dry fruits & nuts": "Dry Fruits & Nuts",
  "snacks & namkeen": "Snacks & Namkeen",
  "biscuits & cookies": "Biscuits & Cookies",
  "ready to eat": "Ready to Eat",
  beverages: "Beverages",
  "dairy & eggs": "Dairy & Eggs",
  "fresh fruits & vegetables": "Fresh Fruits & Vegetables",
  "frozen foods": "Frozen Foods",
  "sweets & bakery": "Sweets & Bakery",
  "personal care": "Personal Care",
  household: "Household",
  "pooja items": "Pooja Items",
  "pickles, chutneys & sauces": "Pickles, Chutneys & Sauces",
  "cooking oils & ghee": "Cooking Oils & Ghee",
  "noodles, pasta & vermicelli": "Noodles, Pasta & Vermicelli",
  "papad, fryums & pani puri": "Papad, Fryums & Pani Puri",
  "breakfast & cereals": "Breakfast & Cereals",
};

/** Legacy shelf labels that should match a department filter. */
const ALIASES: Record<string, string> = {
  "basmati rice": "Rice",
  "non basmati rice": "Rice",
  "groceries general": "General",
  grocery: "General",
  "grocery & staples": "General",
  other: "General",
  namkeen: "Snacks & Namkeen",
  "oms snacks": "Snacks & Namkeen",
  "haldirams delhi": "Snacks & Namkeen",
  "haldiram's delhi": "Snacks & Namkeen",
  kurkure: "Snacks & Namkeen",
  lays: "Snacks & Namkeen",
  milk: "Dairy & Eggs",
  yoghurt: "Dairy & Eggs",
  yogurt: "Dairy & Eggs",
  paneer: "Dairy & Eggs",
  "frozen snacks": "Frozen Foods",
  "frozen vegetables": "Frozen Foods",
  "frozen fruits": "Frozen Foods",
  "frozen paratha": "Frozen Foods",
  "frozen parathas": "Frozen Foods",
  icecream: "Frozen Foods",
  "ice cream": "Frozen Foods",
  vegies: "Fresh Fruits & Vegetables",
  veggies: "Fresh Fruits & Vegetables",
  "pooja products": "Pooja Items",
  "other spices": "Spices & Masala",
  "deep snacks": "Snacks & Namkeen",
  "other snacks": "Snacks & Namkeen",
  papad: "Papad, Fryums & Pani Puri",
  "tea/coffee": "Beverages",
  "deep flour": "Atta & Flour",
  "other flours": "Atta & Flour",
  "bulk flour": "Atta & Flour",
  ghee: "Cooking Oils & Ghee",
  "deep lentils": "Lentils & Pulses",
};

function aliasDepartment(label: string): string | null {
  const key = label.trim().toLowerCase();
  if (!key) return null;
  if (DEPARTMENTS.has(key)) return CANONICAL[key];
  return ALIASES[key] ?? null;
}

/** Product.Category is a department name, or an older shelf label such as "Basmati Rice". */
export function categoryParent(category: string | undefined | null): string {
  const raw = (category ?? "").trim().replace(/\s*\/\s*/g, " / ");
  if (!raw) return "General";
  const sep = " / ";
  const i = raw.indexOf(sep);
  if (i >= 0) {
    const sub = raw.slice(i + sep.length).trim();
    const fromSub = aliasDepartment(sub);
    if (fromSub) return fromSub;
    const parent = raw.slice(0, i).trim();
    return aliasDepartment(parent) ?? parent;
  }
  return aliasDepartment(raw) ?? raw;
}

export function applyProductFilters<T extends FilterableOffer>(
  offers: T[],
  filters: ProductFilterState
): T[] {
  let next = offers.slice();

  if (filters.categories.length > 0) {
    const wanted = new Set(filters.categories.map((category) => category.trim().toLowerCase()).filter(Boolean));
    next = next.filter((o) => wanted.has(categoryParent(o.category).toLowerCase()));
  }

  const min = Number.parseFloat(filters.minPrice);
  const max = Number.parseFloat(filters.maxPrice);
  if (Number.isFinite(min)) {
    next = next.filter((o) => offerUnitPrice(o) >= min);
  }
  if (Number.isFinite(max) && max > 0) {
    next = next.filter((o) => offerUnitPrice(o) <= max);
  }

  switch (filters.sortBy) {
    case "priceAsc":
      next.sort((a, b) => offerUnitPrice(a) - offerUnitPrice(b));
      break;
    case "priceDesc":
      next.sort((a, b) => offerUnitPrice(b) - offerUnitPrice(a));
      break;
    case "nameAsc":
      next.sort((a, b) => a.productName.localeCompare(b.productName));
      break;
    case "discountDesc":
      next.sort((a, b) => b.discountPercent - a.discountPercent || offerUnitPrice(a) - offerUnitPrice(b));
      break;
    default:
      break;
  }

  return next;
}

export function filtersAreActive(filters: ProductFilterState): boolean {
  return categoryFiltersAreActive(filters) || sortIsActive(filters);
}

export function categoryFiltersAreActive(filters: ProductFilterState): boolean {
  return Boolean(filters.categories.length > 0 || filters.minPrice.trim() || filters.maxPrice.trim());
}

export function sortIsActive(filters: ProductFilterState): boolean {
  return filters.sortBy !== "featured";
}
