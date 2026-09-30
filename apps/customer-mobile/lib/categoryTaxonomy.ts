/** Mirrors CatalogCategoryTaxonomy parent → subcategory lists. */
const PARENT_SUBCATEGORIES: Record<string, string[]> = {
  Rice: [],
  "Lentils & Pulses": [],
  "Atta & Flour": [],
  "Spices & Masala": [],
  General: ["Oil & Ghee", "Sugar & Jaggery", "Salt", "Pickles & Chutneys", "Sauces & Condiments", "Baking"],
  "Dry Fruits & Nuts": [],
  "Snacks & Namkeen": ["Namkeen", "Chips", "Snacks", "Noodles"],
  "Biscuits & Cookies": [],
  "Ready to Eat": [],
  Beverages: ["Tea & Coffee", "Juices", "Soft Drinks"],
  "Dairy & Eggs": ["Dairy", "Eggs"],
  "Fresh Fruits & Vegetables": ["Fruits", "Vegetables", "Herbs"],
  "Frozen Foods": [],
  "Sweets & Bakery": ["Indian Sweets", "Bakery", "Cakes & Desserts"],
  "Personal Care": ["Hair Care", "Skin Care", "Bath & Body", "Oral Care", "Baby Care"],
  Household: ["Cleaning", "Laundry", "Kitchen & Household"],
  "Pooja Items": [],
  Other: [],
};

const CAT_SEP = " / ";

export function categorySeparator(): string {
  return CAT_SEP;
}

export function subcategoriesFor(parentName: string): string[] {
  const key = parentName.trim();
  if (!key) return [];
  if (PARENT_SUBCATEGORIES[key]) return PARENT_SUBCATEGORIES[key];
  const hit = Object.keys(PARENT_SUBCATEGORIES).find((n) => n.toLowerCase() === key.toLowerCase());
  return hit ? PARENT_SUBCATEGORIES[hit] : [];
}

export function hasSubcategories(parentName: string): boolean {
  return subcategoriesFor(parentName).length > 0;
}

export function formatCategoryPath(parent: string, sub?: string | null): string {
  const p = parent.trim();
  const s = (sub ?? "").trim();
  if (!p) return "General";
  if (!s || s.toLowerCase() === p.toLowerCase()) return p;
  return `${p}${CAT_SEP}${s}`;
}

export function parseCategoryPath(raw: string): { parent: string; sub: string } {
  const value = (raw || "").trim();
  const idx = value.indexOf(CAT_SEP);
  if (idx > 0) {
    return {
      parent: value.slice(0, idx).trim(),
      sub: value.slice(idx + CAT_SEP.length).trim(),
    };
  }
  return { parent: value || "General", sub: "" };
}