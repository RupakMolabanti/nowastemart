import json, os, re
import psycopg

cs = os.environ["ConnectionStrings__DefaultConnection"]

def g(key: str):
    m = re.search(rf"(?i){re.escape(key)}=([^;]+)", cs)
    return m.group(1) if m else None

STORE_ID = "8ccbe878-a19b-4959-9a0f-d41c41b7c5be"
SEP = " / "

GROUPS = {
    "Rice": [],
    "Lentils & Pulses": [],
    "Atta & Flour": [],
    "Spices & Masala": [],
    "General": ["Oil & Ghee", "Sugar & Jaggery", "Salt", "Pickles & Chutneys", "Sauces & Condiments", "Baking"],
    "Dry Fruits & Nuts": [],
    "Snacks & Namkeen": ["Namkeen", "Chips", "Snacks", "Noodles"],
    "Biscuits & Cookies": [],
    "Ready to Eat": [],
    "Beverages": ["Tea & Coffee", "Juices", "Soft Drinks"],
    "Dairy & Eggs": ["Dairy", "Eggs"],
    "Fresh Fruits & Vegetables": ["Fruits", "Vegetables", "Herbs"],
    "Frozen Foods": [],
    "Sweets & Bakery": ["Indian Sweets", "Bakery", "Cakes & Desserts"],
    "Personal Care": ["Hair Care", "Skin Care", "Bath & Body", "Oral Care", "Baby Care"],
    "Household": ["Cleaning", "Laundry", "Kitchen & Household"],
    "Pooja Items": [],
    "Other": [],
}

allowed = set()
for parent, subs in GROUPS.items():
    allowed.add(parent)
    for sub in subs:
        allowed.add(f"{parent}{SEP}{sub}")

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
        bad_ids = [rid for rid, cat in rows if (cat or "").strip() not in allowed]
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