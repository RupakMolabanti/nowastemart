export type ProductSortBy = "featured" | "priceAsc" | "priceDesc" | "nameAsc" | "discountDesc";

export type ProductFilterState = {
  category: string | null;
  sortBy: ProductSortBy;
  minPrice: string;
  maxPrice: string;
};

export const DEFAULT_PRODUCT_FILTERS: ProductFilterState = {
  category: null,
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

/** Product.Category is stored as the parent department name. */
export function categoryParent(category: string | undefined | null): string {
  const raw = (category ?? "").trim();
  if (!raw) return "General";
  const sep = " / ";
  const i = raw.indexOf(sep);
  return i >= 0 ? raw.slice(0, i).trim() : raw;
}

export function applyProductFilters<T extends FilterableOffer>(
  offers: T[],
  filters: ProductFilterState
): T[] {
  let next = offers.slice();

  if (filters.category) {
    const wanted = filters.category.toLowerCase();
    next = next.filter((o) => categoryParent(o.category).toLowerCase() === wanted);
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
  return Boolean(
    filters.category ||
      filters.sortBy !== "featured" ||
      filters.minPrice.trim() ||
      filters.maxPrice.trim()
  );
}
