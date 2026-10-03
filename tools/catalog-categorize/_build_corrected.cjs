const fs = require("fs");
const XLSX = require("xlsx");

const ALLOWED = new Set([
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
  "Pickles, Chutneys & Sauces",
  "Cooking Oils & Ghee",
  "Noodles, Pasta & Vermicelli",
  "Papad, Fryums & Pani Puri",
  "Breakfast & Cereals",
]);

function normName(s) {
  return String(s || "")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

const STORE_ID = "8ccbe878-a19b-4959-9a0f-d41c41b7c5be";
const wb = XLSX.readFile(
  "C:/Users/Rupak/Downloads/Ashok_Bombay_Product_Category_Mapping_Corrected.xlsx"
);
const mapped = XLSX.utils.sheet_to_json(wb.Sheets["Product Mapping"], { defval: "" });

const instock = JSON.parse(fs.readFileSync("out-final/products-instock-export.json", "utf8"));
const all = JSON.parse(fs.readFileSync("products-export.json", "utf8"));

const byName = new Map();
function addProduct(p) {
  const key = normName(p.name);
  if (!key) return;
  if (!byName.has(key)) byName.set(key, []);
  const list = byName.get(key);
  const idx = list.findIndex((x) => x.id === p.id);
  if (idx >= 0) list[idx] = { ...list[idx], ...p };
  else list.push(p);
}
for (const p of all.products) addProduct(p);
for (const p of instock.products) addProduct(p);

const updates = [];
const seen = new Set();
const unmatched = [];
const invalidCats = [];
const dist = {};
let excelRows = 0;

for (const row of mapped) {
  const name = String(row.Product || "").trim();
  const to = String(row.Category || "").trim();
  if (!name) continue;
  excelRows++;
  if (!ALLOWED.has(to)) {
    invalidCats.push({ name, to });
    continue;
  }
  dist[to] = (dist[to] || 0) + 1;
  const hits = byName.get(normName(name)) || [];
  if (hits.length === 0) {
    unmatched.push(name);
    continue;
  }
  for (const hit of hits) {
    if (seen.has(hit.id)) continue;
    seen.add(hit.id);
    updates.push({
      id: hit.id,
      name: hit.name,
      from: hit.category || "",
      to,
      sku: hit.sku || null,
      barcode: hit.barcode || null,
    });
  }
}

fs.mkdirSync("out-mapped-xlsx", { recursive: true });
const payload = {
  storeId: STORE_ID,
  storeName: "Ashok Bombay",
  source: "Ashok_Bombay_Product_Category_Mapping_Corrected.xlsx",
  excelRows,
  matchedProducts: updates.length,
  unmatchedCount: unmatched.length,
  invalidCats,
  categoryDistribution: Object.fromEntries(Object.entries(dist).sort((a, b) => b[1] - a[1])),
  unmatched,
  updates,
};
fs.writeFileSync("out-mapped-xlsx/category-updates-corrected.json", JSON.stringify(payload, null, 2));
fs.writeFileSync(
  "category-updates.json",
  JSON.stringify({ storeId: STORE_ID, storeName: "Ashok Bombay", updates }, null, 2)
);
console.log(
  JSON.stringify(
    {
      excelRows,
      matchedProducts: updates.length,
      unmatchedCount: unmatched.length,
      unmatched,
      invalidCats,
      wouldChange: updates.filter((u) => u.from !== u.to).length,
      categoryDistribution: payload.categoryDistribution,
    },
    null,
    2
  )
);