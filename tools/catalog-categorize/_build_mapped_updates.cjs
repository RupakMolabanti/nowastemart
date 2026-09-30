const fs = require("fs");
const path = require("path");
const XLSX = require("xlsx");

const SEP = " / ";
const SUB_CANON = {
  "oil & ghee": "Oil & Ghee",
  "sugar & jaggery": "Sugar & Jaggery",
  salt: "Salt",
  "pickles & chutneys": "Pickles & Chutneys",
  "sauces & condiments": "Sauces & Condiments",
  baking: "Baking",
  namkeen: "Namkeen",
  chips: "Chips",
  snacks: "Snacks",
  noodles: "Noodles",
  "tea & coffee": "Tea & Coffee",
  juices: "Juices",
  "soft drinks": "Soft Drinks",
  dairy: "Dairy",
  eggs: "Eggs",
  fruits: "Fruits",
  vegetables: "Vegetables",
  herbs: "Herbs",
  "indian sweets": "Indian Sweets",
  bakery: "Bakery",
  "cakes & desserts": "Cakes & Desserts",
  "hair care": "Hair Care",
  "skin care": "Skin Care",
  "bath & body": "Bath & Body",
  "oral care": "Oral Care",
  "baby care": "Baby Care",
  cleaning: "Cleaning",
  laundry: "Laundry",
  "kitchen & household": "Kitchen & Household",
};

const PARENT_CANON = {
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
  other: "Other",
};

function normBlank(v) {
  const s = String(v ?? "").trim();
  if (!s || s === "—" || s === "-" || s === "–" || s.toLowerCase() === "n/a" || s === "None") return "";
  return s;
}

function formatCategory(parentRaw, subRaw) {
  const parentKey = normBlank(parentRaw).toLowerCase();
  const parent = PARENT_CANON[parentKey] || normBlank(parentRaw) || "General";
  const subKey = normBlank(subRaw).toLowerCase();
  const sub = subKey ? SUB_CANON[subKey] || normBlank(subRaw) : "";
  if (!sub || sub.toLowerCase() === parent.toLowerCase()) return parent;
  return parent + SEP + sub;
}

const wb = XLSX.readFile("C:/Users/Rupak/Downloads/Ashok_Bombay_Mapped_Products.xlsx");
const mapped = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" });

const exportPath = "C:/SupermarketMarketplace/tools/catalog-categorize/out-final/products-instock-export.json";
const exp = JSON.parse(fs.readFileSync(exportPath, "utf8"));
const byName = new Map();
for (const p of exp.products) {
  const key = (p.name || "").trim().toLowerCase();
  if (!byName.has(key)) byName.set(key, []);
  byName.get(key).push(p);
}

const updates = [];
const unmatched = [];
const ambiguous = [];
const unchanged = [];
const dist = {};

for (const row of mapped) {
  const name = String(row.Product || "").trim();
  if (!name) continue;
  const to = formatCategory(row.Category, row.Subcategory);
  dist[to] = (dist[to] || 0) + 1;
  const hits = byName.get(name.toLowerCase()) || [];
  if (hits.length === 0) {
    unmatched.push({ name, to });
    continue;
  }
  if (hits.length > 1) {
    ambiguous.push({ name, to, ids: hits.map((h) => h.id) });
  }
  for (const hit of hits) {
    const from = hit.category || "General";
    if (from === to) {
      unchanged.push({ id: hit.id, name, to });
      continue;
    }
    updates.push({
      id: hit.id,
      name,
      from,
      to,
      sku: hit.sku || null,
      barcode: hit.barcode || null,
    });
  }
}

const outDir = "C:/SupermarketMarketplace/tools/catalog-categorize/out-mapped-xlsx";
fs.mkdirSync(outDir, { recursive: true });
const payload = {
  storeId: exp.storeId,
  storeName: exp.storeName,
  source: "Ashok_Bombay_Mapped_Products.xlsx",
  productCountMapped: mapped.length,
  updateCount: updates.length,
  unchangedCount: unchanged.length,
  unmatchedCount: unmatched.length,
  ambiguousCount: ambiguous.length,
  categoryDistribution: Object.fromEntries(Object.entries(dist).sort((a, b) => b[1] - a[1])),
  updates,
  unmatched: unmatched.slice(0, 100),
  ambiguous,
};
fs.writeFileSync(path.join(outDir, "category-updates-from-xlsx.json"), JSON.stringify(payload, null, 2));
// Also copy as category-updates.json for apply script convenience
fs.writeFileSync(
  "C:/SupermarketMarketplace/tools/catalog-categorize/category-updates.json",
  JSON.stringify({ storeId: payload.storeId, storeName: payload.storeName, updates }, null, 2)
);

console.log(JSON.stringify({
  store: payload.storeName,
  mappedRows: mapped.length,
  updates: updates.length,
  unchanged: unchanged.length,
  unmatched: unmatched.length,
  ambiguous: ambiguous.length,
  top: Object.entries(dist).sort((a,b)=>b[1]-a[1]).slice(0,15),
  unmatchedSample: unmatched.slice(0, 10),
  updateSample: updates.slice(0, 8),
}, null, 2));