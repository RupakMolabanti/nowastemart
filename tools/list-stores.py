import os, sys, psycopg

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
with psycopg.connect(conninfo) as conn:
    with conn.cursor() as cur:
        cur.execute(
            '''
            SELECT s."Id", s."Name", s."IsActive", s."City", u."Email", u."FullName",
                   (SELECT COUNT(*) FROM "Products" pr WHERE pr."StoreId" = s."Id") AS products
            FROM "Stores" s
            JOIN "Users" u ON u."Id" = s."OwnerId"
            ORDER BY s."IsActive" DESC, s."Name"
            '''
        )
        print("id | active | products | name | city | owner email | owner name")
        for r in cur.fetchall():
            print(f"{r[0]} | {r[2]} | {r[6]} | {r[1]!r} | {r[3]!r} | {r[4]} | {r[5]!r}")