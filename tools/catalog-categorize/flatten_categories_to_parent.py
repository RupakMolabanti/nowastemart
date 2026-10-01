"""Flatten Parent / Subcategory values down to parent-only using the fixed 22 departments."""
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
    "Pickles, Chutneys & Sauces",
    "Cooking Oils & Ghee",
    "Noodles, Pasta & Vermicelli",
    "Papad, Fryums & Pani Puri",
    "Breakfast & Cereals",
}

# Legacy path → new parent
LEGACY_SUB = {
    "oil & ghee": "Cooking Oils & Ghee",
    "pickles & chutneys": "Pickles, Chutneys & Sauces",
    "sauces & condiments": "Pickles, Chutneys & Sauces",
    "noodles": "Noodles, Pasta & Vermicelli",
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
            WHERE "IsActive" = true AND "Category" IS NOT NULL AND "Category" <> ''
            """
        )
        rows = cur.fetchall()
        flatten_ids = []
        flatten_cats = []
        for pid, cat in rows:
            raw = (cat or "").strip()
            if SEP in raw:
                parent, _, sub = raw.partition(SEP)
                parent = parent.strip()
                sub = sub.strip()
                mapped = LEGACY_SUB.get(sub.lower())
                if mapped:
                    target = mapped
                else:
                    canon = next((a for a in ALLOWED if a.lower() == parent.lower()), None)
                    target = canon
                if target and target != raw:
                    flatten_ids.append(pid)
                    flatten_cats.append(target)
            else:
                canon = next((a for a in ALLOWED if a.lower() == raw.lower()), None)
                if canon and canon != raw:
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

        print(f"SCANNED={len(rows)} FLATTENED={flat}")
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