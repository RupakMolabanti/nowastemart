import os, psycopg

def parse_cs(raw: str) -> dict[str, str]:
    parts = {}
    for chunk in raw.split(";"):
        chunk = chunk.strip()
        if not chunk or "=" not in chunk:
            continue
        k, v = chunk.split("=", 1)
        parts[k.strip().lower()] = v.strip()
    return parts

raw = os.environ["ConnectionStrings__DefaultConnection"]
p = parse_cs(raw)
conninfo = (
    f"host={p.get('host') or p.get('server')} port={p.get('port') or '5432'} "
    f"dbname={p.get('database') or p.get('initial catalog')} "
    f"user={p.get('username') or p.get('user id') or p.get('userid')} "
    f"password={p['password']} sslmode=require"
)
sql = """
SELECT p."Category",
       COUNT(*) AS products,
       COUNT(*) FILTER (
         WHERE EXISTS (
           SELECT 1 FROM "InventoryItems" i
           WHERE i."ProductId" = p."Id" AND i."Quantity" > i."ReservedQuantity"
         )
       ) AS in_stock
FROM "Products" p
JOIN "Stores" s ON s."Id" = p."StoreId"
WHERE p."IsActive" = true AND s."IsActive" = true
GROUP BY p."Category"
ORDER BY in_stock DESC, products DESC
"""
with psycopg.connect(conninfo) as conn:
    with conn.cursor() as cur:
        cur.execute(sql)
        print("in_stock | products | category")
        for cat, products, in_stock in cur.fetchall():
            label = "<null>" if cat is None else repr(cat)
            print(f"{in_stock} | {products} | {label}")