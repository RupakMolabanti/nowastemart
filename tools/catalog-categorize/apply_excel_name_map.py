"""Apply Excel name→category map to Ashok Bombay products (live DB match)."""
import json, os, re, html
from collections import Counter
import psycopg

cs = os.environ["ConnectionStrings__DefaultConnection"]
MAP_PATH = os.environ.get(
    "EXCEL_NAME_MAP_PATH",
    "tools/catalog-categorize/out-mapped-xlsx/excel-name-category-map.json",
)

def g(key: str):
    m = re.search(rf"(?i){re.escape(key)}=([^;]+)", cs)
    return m.group(1) if m else None

def norm_name(s: str) -> str:
    s = html.unescape(s or "")
    s = re.sub(r"\s+", " ", s).strip().lower()
    return s

payload = json.load(open(MAP_PATH, encoding="utf-8"))
store_id = payload["storeId"]
by_name = {norm_name(k): v for k, v in payload["byName"].items()}

conn = psycopg.connect(
    host=g("Host"),
    port=g("Port") or "5432",
    dbname=g("Database"),
    user=g("Username") or g("User Id"),
    password=g("Password"),
    sslmode="require",
)

with conn:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT p."Id", p."Name", p."Category",
                   COALESCE(SUM(GREATEST(i."Quantity" - i."ReservedQuantity", 0)), 0) AS avail
            FROM "Products" p
            LEFT JOIN "Inventory" i ON i."ProductId" = p."Id"
            WHERE p."StoreId" = %s::uuid AND p."IsActive" = true
            GROUP BY p."Id", p."Name", p."Category"
            """,
            (store_id,),
        )
        rows = cur.fetchall()

        ids, cats = [], []
        unmatched_excel = set(by_name.keys())
        matched = 0
        for pid, name, cat, avail in rows:
            key = norm_name(name)
            to = by_name.get(key)
            if not to:
                continue
            unmatched_excel.discard(key)
            matched += 1
            if (cat or "").strip() != to:
                ids.append(pid)
                cats.append(to)

        updated = 0
        if ids:
            cur.execute(
                """
                UPDATE "Products" AS p
                SET "Category" = v.cat, "UpdatedAtUtc" = NOW()
                FROM UNNEST(%s::uuid[], %s::text[]) AS v(id, cat)
                WHERE p."Id" = v.id
                  AND p."StoreId" = %s::uuid
                  AND p."IsActive" = true
                """,
                (ids, cats, store_id),
            )
            updated = cur.rowcount

        # In-stock taxonomy distribution after apply
        cur.execute(
            """
            SELECT p."Category", COUNT(*)::int
            FROM "Products" p
            INNER JOIN "Inventory" i ON i."ProductId" = p."Id"
            WHERE p."StoreId" = %s::uuid AND p."IsActive" = true
            GROUP BY p."Id", p."Category"
            HAVING COALESCE(SUM(GREATEST(i."Quantity" - i."ReservedQuantity", 0)), 0) > 0
            """,
            (store_id,),
        )
        # can't group that way easily — redo
        cur.execute(
            """
            SELECT p."Category", COUNT(*)::int
            FROM "Products" p
            WHERE p."StoreId" = %s::uuid
              AND p."IsActive" = true
              AND EXISTS (
                SELECT 1 FROM "Inventory" i
                WHERE i."ProductId" = p."Id"
                  AND i."Quantity" > i."ReservedQuantity"
              )
            GROUP BY p."Category"
            ORDER BY COUNT(*) DESC
            """,
            (store_id,),
        )
        instock = cur.fetchall()

        print(f"STORE {store_id}")
        print(f"EXCEL_NAMES={len(by_name)} MATCHED_PRODUCTS={matched} UPDATED={updated} UNMATCHED_EXCEL={len(unmatched_excel)}")
        if unmatched_excel:
            print("UNMATCHED_SAMPLE")
            for n in list(sorted(unmatched_excel))[:20]:
                print(f"  {n}")
        print("INSTOCK_CATEGORIES")
        for cat, n in instock:
            print(f"  {n}\t{cat}")