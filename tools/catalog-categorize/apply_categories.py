import json, os, re
import psycopg

cs = os.environ["ConnectionStrings__DefaultConnection"]
updates_path = os.environ.get(
    "CATEGORY_UPDATES_PATH",
    "tools/catalog-categorize/category-updates.json",
)

def g(key: str):
    m = re.search(rf"(?i){re.escape(key)}=([^;]+)", cs)
    return m.group(1) if m else None

data = json.load(open(updates_path, encoding="utf-8"))
updates = data["updates"]
store_id = data["storeId"]
print(f"STORE {store_id} {data.get('storeName')} updates={len(updates)}")

conn = psycopg.connect(
    host=g("Host"),
    port=g("Port") or "5432",
    dbname=g("Database"),
    user=g("Username") or g("User Id"),
    password=g("Password"),
    sslmode="require",
)

updated = 0
with conn:
    with conn.cursor() as cur:
        for u in updates:
            cur.execute(
                """
                UPDATE "Products"
                SET "Category" = %s
                WHERE "Id" = %s AND "StoreId" = %s AND "IsActive" = true
                """,
                (u["to"], u["id"], store_id),
            )
            updated += cur.rowcount
        cur.execute(
            """
            SELECT "Category", COUNT(*)
            FROM "Products"
            WHERE "StoreId" = %s AND "IsActive" = true
            GROUP BY "Category"
            ORDER BY COUNT(*) DESC
            LIMIT 30
            """,
            (store_id,),
        )
        rows = cur.fetchall()

print(f"UPDATED={updated}")
print("TOP_CATEGORIES")
for cat, n in rows:
    print(f"  {n}\t{cat}")