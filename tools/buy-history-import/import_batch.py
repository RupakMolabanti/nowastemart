import json, os, re, hashlib, uuid
from datetime import datetime, timezone
import psycopg

cs = os.environ["ConnectionStrings__DefaultConnection"]
payload_path = os.environ.get(
    "BUY_HISTORY_PAYLOAD",
    "tools/buy-history-import/invoices/batch-02/approved-import.json",
)
email = os.environ.get("BUY_HISTORY_OWNER_EMAIL", "absupermarket198@gmail.com")

def g(key: str):
    m = re.search(rf"(?i){re.escape(key)}=([^;]+)", cs)
    return m.group(1) if m else None

conn = psycopg.connect(
    host=g("Host"),
    port=g("Port") or "5432",
    dbname=g("Database"),
    user=g("Username") or g("User Id"),
    password=g("Password"),
    sslmode="require",
)

data = json.load(open(payload_path, encoding="utf-8"))
print(f"PAYLOAD {payload_path} status={data.get('status')} lines={data.get('lineCount')}")

with conn, conn.cursor() as cur:
    cur.execute(
        """
        SELECT "Id"
        FROM "Users"
        WHERE lower("Email") = lower(%s)
          AND "Role" = 'Owner'
          AND "IsActive" = true
        """,
        (email,),
    )
    owner = cur.fetchone()
    if not owner:
        raise SystemExit(f"Owner not found: {email}")

    cur.execute(
        """
        SELECT "Id", "Name"
        FROM "Stores"
        WHERE "OwnerId" = %s AND "IsActive" = true
        ORDER BY "CreatedAtUtc"
        LIMIT 1
        """,
        (owner[0],),
    )
    store = cur.fetchone()
    if not store:
        raise SystemExit("No active store for owner")

    store_id, store_name = store
    print(f"STORE {store_id} {store_name}")
    saved = created = 0

    for req in data["requests"]:
        supplier = req["supplierName"]
        invoice = req.get("invoiceNumber")
        received = req.get("receivedAtUtc") or datetime.now(timezone.utc).isoformat()
        print(f"INVOICE {invoice} supplier={supplier} lines={len(req['lines'])}")

        cur.execute(
            """
            SELECT 1 FROM "StoreSuppliers"
            WHERE "StoreId" = %s AND lower("Name") = lower(%s) AND "IsActive" = true
            """,
            (store_id, supplier),
        )
        if cur.fetchone() is None:
            cur.execute(
                """
                INSERT INTO "StoreSuppliers" ("Id", "StoreId", "Name", "IsActive", "CreatedAtUtc")
                VALUES (%s, %s, %s, true, now())
                """,
                (str(uuid.uuid4()), store_id, supplier),
            )

        for line in req["lines"]:
            name = line["name"].strip()
            qty = int(line["quantity"])
            cost = float(line["unitCostPrice"])
            if qty <= 0:
                continue
            sku = line.get("sku")
            product_id = None

            if sku:
                cur.execute(
                    """
                    SELECT "Id" FROM "Products"
                    WHERE "StoreId" = %s AND "Sku" = %s AND "IsActive" = true
                    """,
                    (store_id, sku),
                )
                row = cur.fetchone()
                if row:
                    product_id = row[0]

            if product_id is None:
                cur.execute(
                    """
                    SELECT "Id" FROM "Products"
                    WHERE "StoreId" = %s AND lower("Name") = lower(%s) AND "IsActive" = true
                    """,
                    (store_id, name),
                )
                row = cur.fetchone()
                if row:
                    product_id = row[0]

            if product_id is None:
                h = hashlib.sha256(f"{name}|{sku}".lower().encode()).digest()
                n = int.from_bytes(h[:8], "little") % 10_000_000_000
                barcode = f"2{n:012d}"
                product_id = str(uuid.uuid4())
                price = max(0.01, round(cost * 1.25, 2))
                cur.execute(
                    """
                    INSERT INTO "Products"
                    ("Id", "StoreId", "Barcode", "Sku", "Name", "Category", "UnitPrice", "IsActive", "CreatedAtUtc")
                    VALUES (%s, %s, %s, %s, %s, 'General', %s, true, now())
                    """,
                    (product_id, store_id, barcode, sku, name, price),
                )
                created += 1

            cur.execute(
                """
                INSERT INTO "StockReceipts"
                ("Id", "StoreId", "ProductId", "InventoryItemId", "SupplierName", "InvoiceNumber",
                 "Quantity", "UnitCostPrice", "ExpiryDate", "ReceivedAtUtc", "CreatedAtUtc")
                VALUES
                (%s, %s, %s, NULL, %s, %s, %s, %s, (CURRENT_DATE + INTERVAL '2 years')::date, %s::timestamptz, now())
                """,
                (str(uuid.uuid4()), store_id, product_id, supplier, invoice, qty, cost, received),
            )
            saved += 1

    print(f"SAVED={saved} CREATED_PRODUCTS={created}")