"""Keep only parent department names as allowed categories (no Parent / Sub)."""
import os, re
import psycopg

cs = os.environ["ConnectionStrings__DefaultConnection"]

def g(key: str):
    m = re.search(rf"(?i){re.escape(key)}=([^;]+)", cs)
    return m.group(1) if m else None

STORE_ID = "8ccbe878-a19b-4959-9a0f-d41c41b7c5be"
ALLOWED = {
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
    "Other",
}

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
            SELECT "Id", "Category"
            FROM "Products"
            WHERE "StoreId" = %s::uuid AND "IsActive" = true
            """,
            (STORE_ID,),
        )
        rows = cur.fetchall()
        bad_ids = [rid for rid, cat in rows if (cat or "").strip() not in ALLOWED]
        print(f"ACTIVE={len(rows)} NON_TAXONOMY={len(bad_ids)}")
        if bad_ids:
            cur.execute(
                """
                UPDATE "Products"
                SET "Category" = 'Other', "UpdatedAtUtc" = NOW()
                WHERE "Id" = ANY(%s::uuid[])
                  AND "StoreId" = %s::uuid
                  AND "IsActive" = true
                """,
                (bad_ids, STORE_ID),
            )
            print(f"CLEANED={cur.rowcount}")
        cur.execute(
            """
            SELECT "Category", COUNT(*)
            FROM "Products"
            WHERE "StoreId" = %s::uuid AND "IsActive" = true
            GROUP BY "Category"
            ORDER BY COUNT(*) DESC
            LIMIT 35
            """,
            (STORE_ID,),
        )
        print("TOP_CATEGORIES")
        for cat, n in cur.fetchall():
            print(f"  {n}\t{cat}")
