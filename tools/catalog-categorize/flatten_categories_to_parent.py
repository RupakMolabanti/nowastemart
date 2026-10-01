"""Flatten Parent / Subcategory values down to parent-only, then fold unknowns into Other."""
import os, re
import psycopg

cs = os.environ["ConnectionStrings__DefaultConnection"]

def g(key: str):
    m = re.search(rf"(?i){re.escape(key)}=([^;]+)", cs)
    return m.group(1) if m else None

SEP = " / "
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
            SELECT "Id", "StoreId", "Category"
            FROM "Products"
            WHERE "IsActive" = true AND "Category" IS NOT NULL AND "Category" <> ''
            """
        )
        rows = cur.fetchall()
        flatten_ids = []
        flatten_cats = []
        other_ids = []
        for pid, store_id, cat in rows:
            raw = (cat or "").strip()
            if SEP in raw:
                parent = raw.split(SEP, 1)[0].strip() or "General"
            else:
                parent = raw
            # Canonicalize known parents case-insensitively
            canon = next((a for a in ALLOWED if a.lower() == parent.lower()), None)
            if canon is None:
                other_ids.append(pid)
                continue
            if canon != raw:
                flatten_ids.append(pid)
                flatten_cats.append(canon)

        flat = 0
        if flatten_ids:
            cur.execute(
                """
                UPDATE "Products" AS p
                SET "Category" = v.cat, "UpdatedAtUtc" = NOW()
                FROM UNNEST(%s::uuid[], %s::text[]) AS v(id, cat)
                WHERE p."Id" = v.id AND p."IsActive" = true
                """,
                (flatten_ids, flatten_cats),
            )
            flat = cur.rowcount

        cleaned = 0
        if other_ids:
            cur.execute(
                """
                UPDATE "Products"
                SET "Category" = 'Other', "UpdatedAtUtc" = NOW()
                WHERE "Id" = ANY(%s::uuid[]) AND "IsActive" = true
                """,
                (other_ids,),
            )
            cleaned = cur.rowcount

        print(f"SCANNED={len(rows)} FLATTENED={flat} OTHERED={cleaned}")
        cur.execute(
            """
            SELECT "Category", COUNT(*)
            FROM "Products"
            WHERE "IsActive" = true
            GROUP BY "Category"
            ORDER BY COUNT(*) DESC
            LIMIT 30
            """
        )
        print("TOP_CATEGORIES")
        for cat, n in cur.fetchall():
            print(f"  {n}\t{cat}")