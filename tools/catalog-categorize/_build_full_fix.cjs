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

const STORE_ID = "8ccbe878-a19b-4959-9a0f-d41c41b7c5be";
const wb = XLSX.readFile("C:/Users/Rupak/Downloads/Ashok_Bombay_Mapped_Products.xlsx");
const mapped = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" });

const excelByName = new Map();
for (const row of mapped) {
  const name = String(row.Product || "").trim();
  if (!name) continue;
  excelByName.set(name.toLowerCase(), formatCategory(row.Category, row.Subcategory));
}

// Prefer freshest instock ids, fall back to full export for name→id
const instock = JSON.parse(fs.readFileSync("out-final/products-instock-export.json", "utf8"));
const all = JSON.parse(fs.readFileSync("products-export.json", "utf8"));

const byName = new Map();
for (const p of all.products) {
  const key = (p.name || "").trim().toLowerCase();
  if (!byName.has(key)) byName.set(key, []);
  byName.get(key).push(p);
}
// Overlay instock (more recent categories/ids)
for (const p of instock.products) {
  const key = (p.name || "").trim().toLowerCase();
  if (!byName.has(key)) byName.set(key, []);
  const list = byName.get(key);
  const idx = list.findIndex((x) => x.id === p.id);
  if (idx >= 0) list[idx] = { ...list[idx], ...p };
  else list.push(p);
}

const updates = [];
const seen = new Set();
let excelMatchedProducts = 0;
let excelUnmatched = 0;
const unmatchedNames = [];

for (const [nameKey, to] of excelByName.entries()) {
  const hits = byName.get(nameKey) || [];
  if (hits.length === 0) {
    excelUnmatched++;
    unmatchedNames.push(nameKey);
    continue;
  }
  for (const hit of hits) {
    if (seen.has(hit.id)) continue;
    seen.add(hit.id);
    excelMatchedProducts++;
    const from = hit.category || "";
    updates.push({
      id: hit.id,
      name: hit.name,
      from,
      to,
      sku: hit.sku || null,
      barcode: hit.barcode || null,
      source: "excel",
    });
  }
}

// Everything else in the store → Other (so browse is not polluted by legacy POS categories)
let otherCount = 0;
for (const p of all.products) {
  if (seen.has(p.id)) continue;
  const from = p.category || "";
  if (from === "Other") continue;
  seen.add(p.id);
  otherCount++;
  updates.push({
    id: p.id,
    name: p.name,
    from,
    to: "Other",
    sku: p.sku || null,
    barcode: p.barcode || null,
    source: "other-fallback",
  });
}

const excelUpdates = updates.filter((u) => u.source === "excel");
const changedExcel = excelUpdates.filter((u) => u.from !== u.to);
const dist = {};
for (const u of excelUpdates) dist[u.to] = (dist[u.to] || 0) + 1;

const payload = {
  storeId: STORE_ID,
  storeName: "Ashok Bombay",
  source: "Ashok_Bombay_Mapped_Products.xlsx + Other fallback for non-mapped",
  excelRows: excelByName.size,
  excelMatchedProducts,
  excelUnmatched,
  excelUnmatchedSample: unmatchedNames.slice(0, 20),
  excelForceUpdates: excelUpdates.length,
  excelWouldChange: changedExcel.length,
  otherFallbackUpdates: otherCount,
  updates,
};

fs.writeFileSync("category-updates.json", JSON.stringify({ storeId: payload.storeId, storeName: payload.storeName, updates }, null, 2));
fs.mkdirSync("out-mapped-xlsx", { recursive: true });
fs.writeFileSync("out-mapped-xlsx/category-updates-full-fix.json", JSON.stringify(payload, null, 2));

console.log(JSON.stringify({
  excelRows: payload.excelRows,
  excelMatchedProducts,
  excelUnmatched,
  excelForceUpdates: excelUpdates.length,
  excelWouldChange: changedExcel.length,
  otherFallbackUpdates: otherCount,
  totalUpdates: updates.length,
  excelDistTop: Object.entries(dist).sort((a, b) => b[1] - a[1]).slice(0, 15),
  unmatchedSample: unmatchedNames.slice(0, 10),
  sampleExcelChanges: changedExcel.slice(0, 8),
}, null, 2));