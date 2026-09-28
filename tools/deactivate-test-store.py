"""Soft-delete the Presence Test Store (and deactivate its seed owner)."""
from __future__ import annotations

import os
import sys

import psycopg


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
    raw = os.environ.get("ConnectionStrings__DefaultConnection") or os.environ.get(
        "CONNECTIONSTRINGS__DEFAULTCONNECTION"
    )
    if not raw:
        print("Missing ConnectionStrings__DefaultConnection", file=sys.stderr)
        return 1

    p = parse_cs(raw)
    host = p.get("host") or p.get("server")
    db = p.get("database") or p.get("initial catalog")
    user = p.get("username") or p.get("user id") or p.get("userid")
    password = p.get("password")
    port = p.get("port") or "5432"
    if not all([host, db, user, password]):
        print("Could not parse connection string keys", file=sys.stderr)
        return 1

    store_name = os.environ.get("STORE_NAME", "Presence Test Store").strip()
    owner_email = os.environ.get("OWNER_EMAIL", "test@nowastemart.com").strip().lower()

    conninfo = (
        f"host={host} port={port} dbname={db} user={user} password={password} sslmode=require"
    )
    with psycopg.connect(conninfo) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT s."Id", s."Name", s."IsActive", u."Email"
                FROM "Stores" s
                JOIN "Users" u ON u."Id" = s."OwnerId"
                WHERE s."Name" ILIKE %s
                   OR u."Email" = %s
                ORDER BY s."Name"
                """,
                (store_name, owner_email),
            )
            rows = cur.fetchall()
            print("Matched stores before update:")
            for r in rows:
                print(f"  id={r[0]} name={r[1]!r} active={r[2]} owner={r[3]}")

            if not rows:
                print("No matching store found — nothing to do.")
                return 0

            cur.execute(
                """
                UPDATE "Stores" s
                SET "IsActive" = false, "UpdatedAtUtc" = NOW() AT TIME ZONE 'utc'
                FROM "Users" u
                WHERE u."Id" = s."OwnerId"
                  AND (s."Name" ILIKE %s OR u."Email" = %s)
                  AND s."IsActive" = true
                RETURNING s."Id", s."Name"
                """,
                (store_name, owner_email),
            )
            updated = cur.fetchall()
            print(f"Deactivated {len(updated)} store(s):")
            for r in updated:
                print(f"  id={r[0]} name={r[1]!r}")

            cur.execute(
                """
                UPDATE "Users"
                SET "IsActive" = false, "BillingExempt" = false, "UpdatedAtUtc" = NOW() AT TIME ZONE 'utc'
                WHERE lower("Email") = %s AND "IsActive" = true
                RETURNING "Id", "Email"
                """,
                (owner_email,),
            )
            users = cur.fetchall()
            print(f"Deactivated {len(users)} owner user(s):")
            for r in users:
                print(f"  id={r[0]} email={r[1]}")

        conn.commit()
    print("Done.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())