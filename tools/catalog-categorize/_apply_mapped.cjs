const fs = require("fs");
const pg = require("pg");

(async () => {
  const cs = process.env.ConnectionStrings__DefaultConnection;
  if (!cs) {
    console.error("missing ConnectionStrings__DefaultConnection");
    process.exit(1);
  }
  function g(key) {
    const m = cs.match(new RegExp(key + "=([^;]+)", "i"));
    return m ? m[1] : null;
  }

  const data = JSON.parse(
    fs.readFileSync(
      "C:/SupermarketMarketplace/tools/catalog-categorize/category-updates.json",
      "utf8"
    )
  );
  const updates = data.updates;
  console.log("applying", updates.length, "to store", data.storeId);

  const client = new pg.Client({
    host: g("Host"),
    port: Number(g("Port") || 5432),
    database: g("Database"),
    user: g("Username") || g("User Id"),
    password: g("Password"),
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 60000,
    statement_timeout: 120000,
  });

  await client.connect();
  console.log("connected");

  const ids = updates.map((u) => u.id);
  const cats = updates.map((u) => u.to);

  const res = await client.query(
    `UPDATE "Products" AS p
     SET "Category" = v.cat, "UpdatedAtUtc" = NOW()
     FROM UNNEST($1::uuid[], $2::text[]) AS v(id, cat)
     WHERE p."Id" = v.id
       AND p."StoreId" = $3::uuid
       AND p."IsActive" = true`,
    [ids, cats, data.storeId]
  );
  console.log("UPDATED", res.rowCount);

  const dist = await client.query(
    `SELECT "Category", COUNT(*)::int AS n
     FROM "Products"
     WHERE "StoreId" = $1::uuid AND "IsActive" = true
     GROUP BY "Category"
     ORDER BY n DESC
     LIMIT 25`,
    [data.storeId]
  );
  console.log("TOP", JSON.stringify(dist.rows, null, 2));
  await client.end();
})().catch((err) => {
  console.error("FAILED", err.message || err);
  process.exit(1);
});
