import fs from "fs";
import path from "path";
import pg from "pg";
import { createRequire } from "module";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { categorize } = require("./categorize.js");

const OWNER_EMAIL = process.env.BUY_HISTORY_OWNER_EMAIL || "absupermarket198@gmail.com";
const cs = process.env.ConnectionStrings__DefaultConnection;
if (!cs) {
  console.error("Missing ConnectionStrings__DefaultConnection");
  process.exit(1);
}

function g(key) {
  const re = new RegExp(`${key}=([^;]+)`, "i");
  const m = cs.match(re);
  return m ? m[1].trim() : null;
}

const client = new pg.Client({
  host: g("Host"),
  port: Number(g("Port") || 5432),
  database: g("Database"),
  user: g("Username") || g("User Id"),
  password: g("Password"),
  ssl: { rejectUnauthorized: false },
});

function splitCat(full) {
  const s = String(full || "General");
  if (!s.includes(" / ")) return { category: s, subcategory: "" };
  const [a, ...rest] = s.split(" / ");
  return { category: a.trim(), subcategory: rest.join(" / ").trim() };
}

await client.connect();

const ownerRes = await client.query(
  `SELECT u."Id" FROM "Users" u
   WHERE lower(u."Email") = lower($1) AND u."Role" = 'Owner' AND u."IsActive" = true`,
  [OWNER_EMAIL]
);
if (!ownerRes.rows.length) throw new Error(`Owner not found: ${OWNER_EMAIL}`);
const ownerId = ownerRes.rows[0].Id;

const storeRes = await client.query(
  `SELECT s."Id", s."Name" FROM "Stores" s
   WHERE s."OwnerId" = $1 AND s."IsActive" = true
   ORDER BY s."CreatedAtUtc" LIMIT 1`,
  [ownerId]
);
if (!storeRes.rows.length) throw new Error("No store");
const storeId = storeRes.rows[0].Id;
const storeName = storeRes.rows[0].Name;

// In-stock = available qty > 0 across inventory lots
const prodRes = await client.query(
  `SELECT p."Id", p."Name", p."Sku", p."Barcode", p."Category", p."StockCode",
          COALESCE(SUM(GREATEST(i."Quantity" - i."ReservedQuantity", 0)), 0)::int AS available
   FROM "Products" p
   LEFT JOIN "Inventory" i ON i."ProductId" = p."Id" AND COALESCE(i."IsDamaged", false) = false
   WHERE p."StoreId" = $1 AND p."IsActive" = true
   GROUP BY p."Id", p."Name", p."Sku", p."Barcode", p."Category", p."StockCode"
   HAVING COALESCE(SUM(GREATEST(i."Quantity" - i."ReservedQuantity", 0)), 0) > 0
   ORDER BY p."Name"`,
  [storeId]
);

const products = prodRes.rows.map((r) => ({
  id: r.Id,
  name: r.Name || "",
  sku: r.Sku,
  barcode: r.Barcode,
  category: r.Category || "General",
  stockCode: r.StockCode,
  available: r.available,
}));

console.log(`STORE ${storeId} ${storeName}`);
console.log(`INSTOCK_COUNT ${products.length}`);

const exportPayload = {
  ownerEmail: OWNER_EMAIL,
  storeId,
  storeName,
  productCount: products.length,
  inStockOnly: true,
  products,
};
fs.writeFileSync(
  path.join(__dirname, "products-instock-export.json"),
  JSON.stringify(exportPayload, null, 2),
  "utf8"
);

const updates = [];
const reportRows = [];
const dist = new Map();

for (const p of products) {
  const to = categorize({ name: p.name, category: p.category });
  const from = p.category || "General";
  if (to !== from) {
    updates.push({ id: p.id, from, to, name: p.name });
  }
  const parts = splitCat(to);
  reportRows.push({
    id: p.id,
    name: p.name,
    sku: p.sku || "",
    barcode: p.barcode || "",
    available: p.available,
    previousCategory: from,
    category: parts.category,
    subcategory: parts.subcategory,
    fullCategory: to,
  });
  dist.set(to, (dist.get(to) || 0) + 1);
}

const updatesPayload = {
  storeId,
  storeName,
  inStockOnly: true,
  generatedAtUtc: new Date().toISOString(),
  productCount: products.length,
  updateCount: updates.length,
  categoryDistribution: Object.fromEntries([...dist.entries()].sort((a, b) => b[1] - a[1])),
  updates: updates.map(({ id, from, to }) => ({ id, from, to })),
};
fs.writeFileSync(
  path.join(__dirname, "category-updates-instock.json"),
  JSON.stringify(updatesPayload, null, 2),
  "utf8"
);

console.log(`UPDATES ${updates.length}`);

// Apply ONLY these in-stock product IDs
if (updates.length) {
  const ids = updates.map((u) => u.id);
  const cats = updates.map((u) => u.to);
  const applyRes = await client.query(
    `UPDATE "Products" AS p
     SET "Category" = v.cat
     FROM UNNEST($1::uuid[], $2::text[]) AS v(id, cat)
     WHERE p."Id" = v.id
       AND p."StoreId" = $3::uuid
       AND p."IsActive" = true`,
    [ids, cats, storeId]
  );
  console.log(`UPDATED_ROWS ${applyRes.rowCount}`);
} else {
  console.log("UPDATED_ROWS 0");
}

// Verify sample butter biscuits are not dairy
const verify = await client.query(
  `SELECT p."Name", p."Category",
          COALESCE(SUM(GREATEST(i."Quantity" - i."ReservedQuantity", 0)), 0)::int AS available
   FROM "Products" p
   LEFT JOIN "Inventory" i ON i."ProductId" = p."Id"
   WHERE p."StoreId" = $1 AND p."IsActive" = true
     AND (
       lower(p."Name") LIKE '%butter%biscuit%'
       OR lower(p."Name") LIKE '%butter%cookie%'
       OR lower(p."Name") LIKE '%good day%'
       OR lower(p."Name") LIKE '%goodday%'
     )
   GROUP BY p."Id", p."Name", p."Category"
   HAVING COALESCE(SUM(GREATEST(i."Quantity" - i."ReservedQuantity", 0)), 0) > 0
   ORDER BY p."Name"
   LIMIT 30`,
  [storeId]
);
console.log("VERIFY_BUTTER_BISCUIT_SAMPLES");
for (const r of verify.rows) {
  console.log(`  ${r.available}\t${r.Category}\t${r.Name}`);
}

// Markdown report
reportRows.sort((a, b) => {
  const c = a.category.localeCompare(b.category);
  if (c) return c;
  const s = a.subcategory.localeCompare(b.subcategory);
  if (s) return s;
  return a.name.localeCompare(b.name);
});

const lines = [];
lines.push("# In-stock product categories");
lines.push("");
lines.push(`- Store: **${storeName}**`);
lines.push(`- Generated (UTC): ${new Date().toISOString()}`);
lines.push(`- In-stock products: **${products.length}**`);
lines.push(`- Categories updated: **${updates.length}**`);
lines.push(`- Scope: only products with available quantity > 0 (Quantity âˆ’ ReservedQuantity). Out-of-stock products were not changed.`);
lines.push("");
lines.push("## Category distribution");
lines.push("");
lines.push("| Category | Count |");
lines.push("|---|---:|");
for (const [cat, n] of [...dist.entries()].sort((a, b) => b[1] - a[1])) {
  lines.push(`| ${cat} | ${n} |`);
}
lines.push("");
lines.push("## Products");
lines.push("");
lines.push("| Product | Available | Category | Subcategory | Previous |");
lines.push("|---|---:|---|---|---|");
for (const r of reportRows) {
  const esc = (x) => String(x ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
  lines.push(
    `| ${esc(r.name)} | ${r.available} | ${esc(r.category)} | ${esc(r.subcategory)} | ${esc(r.previousCategory)} |`
  );
}
lines.push("");

const reportPath = path.join(__dirname, "instock-category-report.md");
fs.writeFileSync(reportPath, lines.join("\n"), "utf8");

// Also CSV for easy review
const csvPath = path.join(__dirname, "instock-category-report.csv");
const csv = [
  "name,available,category,subcategory,full_category,previous_category,sku,barcode,id",
  ...reportRows.map((r) =>
    [r.name, r.available, r.category, r.subcategory, r.fullCategory, r.previousCategory, r.sku, r.barcode, r.id]
      .map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`)
      .join(",")
  ),
].join("\n");
fs.writeFileSync(csvPath, csv, "utf8");

console.log(`REPORT ${reportPath}`);
console.log(`CSV ${csvPath}`);

await client.end();