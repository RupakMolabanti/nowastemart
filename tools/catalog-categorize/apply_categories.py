import json, os, re
import psycopg
from psycopg.rows import tuple_row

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

ids = [u["id"] for u in updates]
cats = [u["to"] for u in updates]

with conn:
    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE "Products" AS p
            SET "Category" = v.cat
            FROM UNNEST(%s::uuid[], %s::text[]) AS v(id, cat)
            WHERE p."Id" = v.id
              AND p."StoreId" = %s::uuid
              AND p."IsActive" = true
            """,
            (ids, cats, store_id),
        )
        updated = cur.rowcount
        cur.execute(
            """
            SELECT "Category", COUNT(*)
            FROM "Products"
            WHERE "StoreId" = %s::uuid AND "IsActive" = true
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