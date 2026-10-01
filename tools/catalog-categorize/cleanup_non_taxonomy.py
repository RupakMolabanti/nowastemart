"""Keep only the fixed 22 parent departments as allowed categories."""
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
    "Pickles, Chutneys & Sauces",
    "Cooking Oils & Ghee",
    "Noodles, Pasta & Vermicelli",
    "Papad, Fryums & Pani Puri",
    "Breakfast & Cereals",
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
        # Do not invent mappings — report only. Product remap is a separate guided step.
        bad = [(rid, cat) for rid, cat in rows if (cat or "").strip() not in ALLOWED]
        print(f"ACTIVE={len(rows)} ALLOWED_CATS={len(ALLOWED)} NON_TAXONOMY={len(bad)}")
        from collections import Counter
        dist = Counter((cat or "").strip() or "(blank)" for _, cat in bad)
        print("NON_TAXONOMY_TOP")
        for cat, n in dist.most_common(25):
            print(f"  {n}\t{cat}")
        cur.execute(
            """
            SELECT "Category", COUNT(*)
            FROM "Products"
            WHERE "StoreId" = %s::uuid AND "IsActive" = true
              AND "Category" = ANY(%s)
            GROUP BY "Category"
            ORDER BY COUNT(*) DESC
            """,
            (STORE_ID, list(ALLOWED)),
        )
        print("TAXONOMY_CATEGORIES")
        for cat, n in cur.fetchall():
            print(f"  {n}\t{cat}")