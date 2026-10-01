/** Mirrors CatalogCategoryTaxonomy — parent departments only (no subcategories). */
const PARENT_CATEGORIES = [
  "Rice",
  "Lentils & Pulses",
  "Atta & Flour",
  "Spices & Masala",
  "General",
  "Dry Fruits & Nuts",
  "Snacks & Namkeen",
  "Biscuits & Cookies",
  "Ready to Eat",
  "Beverages",
  "Dairy & Eggs",
  "Fresh Fruits & Vegetables",
  "Frozen Foods",
  "Sweets & Bakery",
  "Personal Care",
  "Household",
  "Pooja Items",
  "Other",
] as const;

const CAT_SEP = " / ";

export function categorySeparator(): string {
  return CAT_SEP;
}

export function parentCategories(): string[] {
  return [...PARENT_CATEGORIES];
}

export function subcategoriesFor(_parentName: string): string[] {
  return [];
}

export function hasSubcategories(_parentName: string): boolean {
  return false;
}

export function formatCategoryPath(parent: string, _sub?: string | null): string {
  const p = parent.trim();
  return p || "General";
}

export function parseCategoryPath(raw: string): { parent: string; sub: string } {
  const value = (raw || "").trim();
  const idx = value.indexOf(CAT_SEP);
  if (idx > 0) {
    return {
      parent: value.slice(0, idx).trim() || "General",
      sub: "",
    };
  }
  return { parent: value || "General", sub: "" };
}
