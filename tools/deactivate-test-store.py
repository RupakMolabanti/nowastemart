"""Soft-delete the manually created Test Store (keeps owner account)."""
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
    store_name = os.environ.get("STORE_NAME", "Test Store").strip()
    store_id = (os.environ.get("STORE_ID") or "").strip()

    conninfo = (
        f"host={host} port={port} dbname={db} user={user} password={password} sslmode=require"
    )
    with psycopg.connect(conninfo) as conn:
        with conn.cursor() as cur:
            if store_id:
                cur.execute(
                    '''
                    SELECT s."Id", s."Name", s."IsActive", u."Email"
                    FROM "Stores" s
                    JOIN "Users" u ON u."Id" = s."OwnerId"
                    WHERE s."Id" = %s::uuid
                    ''',
                    (store_id,),
                )
            else:
                cur.execute(
                    '''
                    SELECT s."Id", s."Name", s."IsActive", u."Email"
                    FROM "Stores" s
                    JOIN "Users" u ON u."Id" = s."OwnerId"
                    WHERE s."Name" = %s
                    ORDER BY s."Name"
                    ''',
                    (store_name,),
                )
            rows = cur.fetchall()
            print("Matched stores before update:")
            for r in rows:
                print(f"  id={r[0]} name={r[1]!r} active={r[2]} owner={r[3]}")
            if not rows:
                print("No matching store found — nothing to do.")
                return 0

            # Never touch Ashok Bombay / real stores by name mistake.
            protected = {"ashok bombay", "superrmart"}
            for r in rows:
                if (r[1] or "").strip().lower() in protected:
                    print(f"Refusing to deactivate protected store {r[1]!r}", file=sys.stderr)
                    return 2

            ids = [str(r[0]) for r in rows]
            cur.execute(
                '''
                UPDATE "Stores"
                SET "IsActive" = false, "UpdatedAtUtc" = NOW() AT TIME ZONE 'utc'
                WHERE "Id" = ANY(%s::uuid[]) AND "IsActive" = true
                RETURNING "Id", "Name"
                ''',
                (ids,),
            )
            updated = cur.fetchall()
            print(f"Deactivated {len(updated)} store(s):")
            for r in updated:
                print(f"  id={r[0]} name={r[1]!r}")
        conn.commit()
    print("Done.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())