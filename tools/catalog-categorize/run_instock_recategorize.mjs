import fs from "fs";
import path from "path";
import pg from "pg";
import { createRequire } from "module";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { categorize } = require("./categorize.js");

const OWNER_EMAIL = process.env.BUY_HISTORY_OWNER_EMAIL || "absupermarket198@gmail.com";
const DRY_RUN = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true";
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

const prodRes = await client.query(
  `SELECT p."Id", p."Name", p."Sku", p."Barcode", p."Category", p."StockCode",
          COALESCE(SUM(GREATEST(i."Quantity" - i."ReservedQuantity", 0)), 0)::int AS available
   FROM "Products" p
   LEFT JOIN "Inventory" i ON i."ProductId" = p."Id" AND COALESCE(i."IsDamaged", false) = false
   WHERE p."StoreId" = $1 AND p."IsActive" = true
   GROUP BY p."Id", p."Name", p."Sku", p."Barcode", p."Category", p."StockCode"
   ORDER BY p."Name"`,
  [storeId]
);

const all = prodRes.rows.map((r) => ({
  id: r.Id,
  name: r.Name || "",
  sku: r.Sku,
  barcode: r.Barcode,
  category: r.Category || "General",
  stockCode: r.StockCode,
  available: r.available,
}));

const instock = all.filter((p) => p.available > 0);
const oos = all.filter((p) => p.available <= 0);

console.log(`STORE ${storeId} ${storeName}`);
console.log(`INSTOCK_COUNT ${instock.length}`);
console.log(`OOS_COUNT ${oos.length}`);
console.log(`DRY_RUN ${DRY_RUN}`);

fs.writeFileSync(
  path.join(__dirname, "products-instock-export.json"),
  JSON.stringify(
    {
      ownerEmail: OWNER_EMAIL,
      storeId,
      storeName,
      productCount: instock.length,
      inStockOnly: true,
      products: instock,
    },
    null,
    2
  ),
  "utf8"
);

const updates = [];
const reportRows = [];
const dist = new Map();

for (const p of instock) {
  const to = categorize({ name: p.name, category: p.category });
  const from = p.category || "General";
  if (to !== from) updates.push({ id: p.id, from, to, name: p.name, scope: "instock" });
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

let oosUpdates = 0;
for (const p of oos) {
  const from = p.category || "General";
  if (from !== "Other") {
    updates.push({ id: p.id, from, to: "Other", name: p.name, scope: "oos" });
    oosUpdates++;
  }
}

const updatesPayload = {
  storeId,
  storeName,
  generatedAtUtc: new Date().toISOString(),
  inStockCount: instock.length,
  oosCount: oos.length,
  updateCount: updates.length,
  oosMovedToOther: oosUpdates,
  categoryDistribution: Object.fromEntries([...dist.entries()].sort((a, b) => b[1] - a[1])),
  updates: updates.map(({ id, from, to, scope }) => ({ id, from, to, scope })),
};
fs.writeFileSync(
  path.join(__dirname, "category-updates-instock.json"),
  JSON.stringify(updatesPayload, null, 2),
  "utf8"
);

console.log(`INSTOCK_UPDATES ${updates.filter((u) => u.scope === "instock").length}`);
console.log(`OOS_TO_OTHER ${oosUpdates}`);
console.log(`TOTAL_UPDATES ${updates.length}`);

if (!DRY_RUN && updates.length) {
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
  console.log(`UPDATED_ROWS ${DRY_RUN ? "skipped(dry-run)" : 0}`);
}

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
       OR lower(p."Name") LIKE '%gd butter%'
       OR lower(p."Name") LIKE '%masala%groundnut%'
       OR lower(p."Name") LIKE '%masala%peanut%'
       OR lower(p."Name") LIKE '%tea masala%'
       OR lower(p."Name") LIKE '%masala tea%'
     )
   GROUP BY p."Id", p."Name", p."Category"
   ORDER BY p."Name"
   LIMIT 40`,
  [storeId]
);
console.log("VERIFY_TRAP_SAMPLES");
for (const r of verify.rows) {
  // In dry-run, show proposed category from memory for instock
  const proposed = instock.find((p) => p.name === r.Name);
  const shown = DRY_RUN && proposed
    ? categorize({ name: proposed.name, category: proposed.category })
    : r.Category;
  console.log(`  ${r.available}\t${shown}\t${r.Name}`);
}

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
lines.push(`- In-stock products: **${instock.length}**`);
lines.push(`- Out-of-stock moved to Other: **${oosUpdates}**`);
lines.push(`- In-stock category updates: **${updates.filter((u) => u.scope === "instock").length}**`);
lines.push(`- Dry run: **${DRY_RUN}**`);
lines.push("");
lines.push("## Category distribution (in-stock)");
lines.push("");
lines.push("| Category | Count |");
lines.push("|---|---:|");
for (const [c, n] of [...dist.entries()].sort((a, b) => b[1] - a[1])) {
  lines.push(`| ${c} | ${n} |`);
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

fs.writeFileSync(path.join(__dirname, "instock-category-report.md"), lines.join("\n"), "utf8");
const csv = [
  "name,available,category,subcategory,full_category,previous_category,sku,barcode,id",
  ...reportRows.map((r) =>
    [r.name, r.available, r.category, r.subcategory, r.fullCategory, r.previousCategory, r.sku, r.barcode, r.id]
      .map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`)
      .join(",")
  ),
].join("\n");
fs.writeFileSync(path.join(__dirname, "instock-category-report.csv"), csv, "utf8");
console.log("REPORT written");

await client.end();
