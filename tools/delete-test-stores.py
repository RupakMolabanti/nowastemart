"""Hard-delete Test Store rows (and related data) from production Postgres.

Never touches Ashok Bombay.
"""
from __future__ import annotations

import os
import sys

import psycopg
from psycopg import errors


PROTECTED_NAMES = {"ashok bombay"}


def parse_cs(raw: str) -> dict[str, str]:
    parts = {}
    for chunk in raw.split(";"):
        chunk = chunk.strip()
        if not chunk or "=" not in chunk:
            continue
        k, v = chunk.split("=", 1)
        parts[k.strip().lower()] = v.strip()
    return parts


def main() -> int:
    raw = os.environ.get("ConnectionStrings__DefaultConnection") or ""
    if not raw:
        print("Missing ConnectionStrings__DefaultConnection", file=sys.stderr)
        return 1

    p = parse_cs(raw)
    # Match tools/list-stores.py connection construction exactly.
    host = p.get("host") or p.get("server")
    port = p.get("port") or "5432"
    db = p.get("database") or p.get("initial catalog")
    user = p.get("username") or p.get("user id") or p.get("userid")
    password = p["password"]
    conninfo = (
        f"host={host} port={port} "
        f"dbname={db} "
        f"user={user} "
        f"password={password} sslmode=require"
    )
    print(f"Connecting host={host} port={port} db={db} user={user}")

    extra_ids = [
        x.strip()
        for x in (os.environ.get("STORE_IDS") or "").split(",")
        if x.strip()
    ]

    with psycopg.connect(conninfo) as conn:
        conn.execute("SET statement_timeout = 0")
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT s."Id", s."Name", s."IsActive",
                       (SELECT COUNT(*) FROM "Products" pr WHERE pr."StoreId" = s."Id") AS products,
                       (SELECT COUNT(*) FROM "Orders" o WHERE o."StoreId" = s."Id") AS orders
                FROM "Stores" s
                WHERE lower(trim(s."Name")) = 'test store'
                   OR s."Id" = ANY(%s::uuid[])
                ORDER BY s."Name", s."IsActive" DESC
                """,
                (extra_ids,),
            )
            rows = cur.fetchall()
            print("Matched stores:")
            for r in rows:
                print(
                    f"  id={r[0]} name={r[1]!r} active={r[2]} products={r[3]} orders={r[4]}"
                )
            if not rows:
                print("No Test Store rows found.")
                return 0

            for r in rows:
                if (r[1] or "").strip().lower() in PROTECTED_NAMES:
                    print(f"Refusing protected store {r[1]!r}", file=sys.stderr)
                    return 2

            ids = [str(r[0]) for r in rows]
            params = {"ids": ids}

            delete_steps = [
                'DELETE FROM "OrderStatusHistory" WHERE "OrderId" IN (SELECT "Id" FROM "Orders" WHERE "StoreId" = ANY(%(ids)s::uuid[]))',
                'DELETE FROM "OrderItems" WHERE "OrderId" IN (SELECT "Id" FROM "Orders" WHERE "StoreId" = ANY(%(ids)s::uuid[]))',
                'DELETE FROM "OrderReturnRequests" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "Orders" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "WalletLedgerEntries" WHERE "WalletId" IN (SELECT "Id" FROM "CustomerWallets" WHERE "StoreId" = ANY(%(ids)s::uuid[]))',
                'DELETE FROM "CustomerWallets" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "CartItems" WHERE "CartId" IN (SELECT "Id" FROM "Carts" WHERE "StoreId" = ANY(%(ids)s::uuid[]))',
                'DELETE FROM "Carts" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "WishlistItems" WHERE "ProductId" IN (SELECT "Id" FROM "Products" WHERE "StoreId" = ANY(%(ids)s::uuid[]))',
                'DELETE FROM "StockWatches" WHERE "ProductId" IN (SELECT "Id" FROM "Products" WHERE "StoreId" = ANY(%(ids)s::uuid[]))',
                'DELETE FROM "StoreBannerProducts" WHERE "StoreBannerId" IN (SELECT "Id" FROM "StoreBanners" WHERE "StoreId" = ANY(%(ids)s::uuid[]))',
                'DELETE FROM "StoreBanners" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "StoreEnquiries" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "OwnerTasks" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "SaleEvents" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "PosSyncLogs" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "StockReceipts" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "PickupVisitItems" WHERE "PickupVisitId" IN (SELECT "Id" FROM "PickupVisits" WHERE "StoreId" = ANY(%(ids)s::uuid[]))',
                'DELETE FROM "PickupVisits" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "StoreSuppliers" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "StoreSubscriptions" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "WooCommerceStoreConnections" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "PosApiCredentials" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "Inventory" WHERE "ProductId" IN (SELECT "Id" FROM "Products" WHERE "StoreId" = ANY(%(ids)s::uuid[]))',
                'DELETE FROM "Products" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "Stores" WHERE "Id" = ANY(%(ids)s::uuid[])',
            ]

            for i, sql in enumerate(delete_steps):
                sp = f"sp_{i}"
                cur.execute(f"SAVEPOINT {sp}")
                try:
                    cur.execute(sql, params)
                    tail = sql.split(" FROM ", 1)[1][:90]
                    print(f"OK ({cur.rowcount}) {tail}")
                    cur.execute(f"RELEASE SAVEPOINT {sp}")
                except errors.UndefinedTable as ex:
                    cur.execute(f"ROLLBACK TO SAVEPOINT {sp}")
                    print(f"SKIP missing table: {ex}")
                except Exception as ex:
                    cur.execute(f"ROLLBACK TO SAVEPOINT {sp}")
                    print(f"ERR: {sql[:70]} -> {ex}", file=sys.stderr)
                    conn.rollback()
                    return 3

            conn.commit()

            cur.execute(
                """
                SELECT s."Id", s."Name"
                FROM "Stores" s
                WHERE lower(trim(s."Name")) = 'test store'
                   OR s."Id" = ANY(%s::uuid[])
                """,
                (ids,),
            )
            left = cur.fetchall()
            if left:
                print("WARNING: still present after delete:")
                for r in left:
                    print(f"  id={r[0]} name={r[1]!r}")
                return 4

            print("All matched Test Store rows removed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
