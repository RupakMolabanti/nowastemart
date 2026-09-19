import json, os, re
import psycopg

cs = os.environ["ConnectionStrings__DefaultConnection"]
email = os.environ.get("BUY_HISTORY_OWNER_EMAIL", "absupermarket198@gmail.com")

def g(key: str):
    m = re.search(rf"(?i){re.escape(key)}=([^;]+)", cs)
    return m.group(1) if m else None

conn = psycopg.connect(
    host=g("Host"),
    port=g("Port") or "5432",
    dbname=g("Database"),
    user=g("Username") or g("User Id"),
    password=g("Password"),
    sslmode="require",
)

out_path = "tools/catalog-categorize/products-export.json"

with conn, conn.cursor() as cur:
    cur.execute(
        """
        SELECT u."Id" FROM "Users" u
        WHERE lower(u."Email") = lower(%s) AND u."Role" = 'Owner' AND u."IsActive" = true
        """,
        (email,),
    )
    owner = cur.fetchone()
    if not owner:
        raise SystemExit(f"Owner not found: {email}")

    cur.execute(
        """
        SELECT s."Id", s."Name" FROM "Stores" s
        WHERE s."OwnerId" = %s AND s."IsActive" = true
        ORDER BY s."CreatedAtUtc" LIMIT 1
        """,
        (owner[0],),
    )
    store = cur.fetchone()
    if not store:
        raise SystemExit("No store")

    store_id, store_name = store
    cur.execute(
        """
        SELECT p."Id", p."Name", p."Sku", p."Barcode", p."Category", p."StockCode"
        FROM "Products" p
        WHERE p."StoreId" = %s AND p."IsActive" = true
        ORDER BY p."Name"
        """,
        (store_id,),
    )
    rows = cur.fetchall()

products = [
    {
        "id": str(r[0]),
        "name": r[1] or "",
        "sku": r[2],
        "barcode": r[3],
        "category": r[4] or "General",
        "stockCode": r[5],
    }
    for r in rows
]

# category distribution
from collections import Counter
dist = Counter(p["category"] for p in products)

payload = {
    "ownerEmail": email,
    "storeId": str(store_id),
    "storeName": store_name,
    "productCount": len(products),
    "categoryDistribution": dict(dist.most_common()),
    "products": products,
}
os.makedirs(os.path.dirname(out_path), exist_ok=True)
with open(out_path, "w", encoding="utf-8") as f:
    json.dump(payload, f, ensure_ascii=False, indent=2)

print(f"STORE {store_id} {store_name}")
print(f"PRODUCTS={len(products)}")
print("TOP_CATEGORIES", dist.most_common(15))