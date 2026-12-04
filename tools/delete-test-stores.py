"""Hard-delete Test Store rows (and related data) from production Postgres.

Never touches Ashok Bombay. Matches by name 'test store' and optional STORE_IDS.
"""
from __future__ import annotations

import os
import sys

import psycopg
from psycopg import errors


PROTECTED_NAMES = {"ashok bombay"}


def parse_cs(raw: str) -> dict[str, str]:
    parts: dict[str, str] = {}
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
    host = p.get("host") or p.get("server")
    db = p.get("database") or p.get("initial catalog")
    user = p.get("username") or p.get("user id") or p.get("userid")
    password = p.get("password")
    port = p.get("port") or "5432"
    conninfo = (
        f"host={host} port={port} dbname={db} user={user} password={password} sslmode=require"
    )

    extra_ids = [
        x.strip()
        for x in (os.environ.get("STORE_IDS") or "").split(",")
        if x.strip()
    ]

    with psycopg.connect(conninfo) as conn:
        conn.execute("SET statement_timeout = '0'")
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

            # Hide from the app immediately even if hard-delete hits a blocker later.
            cur.execute(
                'UPDATE "Stores" SET "IsActive" = FALSE WHERE "Id" = ANY(%(ids)s::uuid[])',
                params,
            )
            print(f"Deactivated {cur.rowcount} store(s)")
            conn.commit()

            # Explicit child deletes in dependency order (schema-accurate names).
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
                'DELETE FROM "StoreBannerProducts" WHERE "BannerId" IN (SELECT "Id" FROM "StoreBanners" WHERE "StoreId" = ANY(%(ids)s::uuid[]))',
                'DELETE FROM "StoreBannerProducts" WHERE "ProductId" IN (SELECT "Id" FROM "Products" WHERE "StoreId" = ANY(%(ids)s::uuid[]))',
                'DELETE FROM "StoreBanners" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "StoreEnquiries" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "OwnerTasks" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "SaleEvents" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "PosSyncLogs" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "PosApiCredentials" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "StockReceipts" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "PickupVisitItems" WHERE "PickupVisitId" IN (SELECT "Id" FROM "PickupVisits" WHERE "StoreId" = ANY(%(ids)s::uuid[]))',
                'DELETE FROM "PickupVisits" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "StoreSuppliers" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "StoreSubscriptions" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "WooCommerceStoreConnections" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
                'DELETE FROM "Inventory" WHERE "ProductId" IN (SELECT "Id" FROM "Products" WHERE "StoreId" = ANY(%(ids)s::uuid[]))',
                'DELETE FROM "Products" WHERE "StoreId" = ANY(%(ids)s::uuid[])',
            ]

            for i, sql in enumerate(delete_steps):
                sp = f"sp_{i}"
                cur.execute(f"SAVEPOINT {sp}")
                try:
                    cur.execute(sql, params)
                    print(f"OK ({cur.rowcount}) {sql[:100]}")
                    cur.execute(f"RELEASE SAVEPOINT {sp}")
                except (errors.UndefinedTable, errors.UndefinedColumn) as ex:
                    cur.execute(f"ROLLBACK TO SAVEPOINT {sp}")
                    print(f"SKIP: {ex}")
                except Exception as ex:
                    cur.execute(f"ROLLBACK TO SAVEPOINT {sp}")
                    print(f"WARN continue: {sql[:70]} -> {ex}")

            # Any remaining tables that FK to Stores.Id (catch-all).
            cur.execute(
                """
                SELECT DISTINCT
                    quote_ident(tc.table_schema) || '.' || quote_ident(tc.table_name) AS tbl,
                    quote_ident(kcu.column_name) AS col
                FROM information_schema.table_constraints tc
                JOIN information_schema.key_column_usage kcu
                  ON tc.constraint_name = kcu.constraint_name
                 AND tc.table_schema = kcu.table_schema
                JOIN information_schema.constraint_column_usage ccu
                  ON ccu.constraint_name = tc.constraint_name
                 AND ccu.table_schema = tc.table_schema
                WHERE tc.constraint_type = 'FOREIGN KEY'
                  AND ccu.table_name = 'Stores'
                  AND ccu.column_name = 'Id'
                  AND tc.table_name <> 'Stores'
                ORDER BY 1
                """
            )
            fk_refs = cur.fetchall()
            print(f"FK refs to Stores: {len(fk_refs)}")
            for j, (tbl, col) in enumerate(fk_refs):
                sp = f"fk_{j}"
                sql = f"DELETE FROM {tbl} WHERE {col} = ANY(%(ids)s::uuid[])"
                cur.execute(f"SAVEPOINT {sp}")
                try:
                    cur.execute(sql, params)
                    print(f"OK FK ({cur.rowcount}) {tbl}.{col}")
                    cur.execute(f"RELEASE SAVEPOINT {sp}")
                except Exception as ex:
                    cur.execute(f"ROLLBACK TO SAVEPOINT {sp}")
                    print(f"WARN FK: {tbl}.{col} -> {ex}")

            cur.execute(
                'DELETE FROM "Stores" WHERE "Id" = ANY(%(ids)s::uuid[])',
                params,
            )
            print(f"Deleted Stores rows: {cur.rowcount}")
            conn.commit()

            cur.execute(
                """
                SELECT s."Id", s."Name", s."IsActive"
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
                    print(f"  id={r[0]} name={r[1]!r} active={r[2]}")
                return 4

            print("All matched Test Store rows removed.")

            cur.execute(
                'SELECT s."Id", s."Name", s."IsActive" FROM "Stores" s ORDER BY s."Name"'
            )
            print("Remaining stores:")
            for r in cur.fetchall():
                print(f"  id={r[0]} name={r[1]!r} active={r[2]}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
