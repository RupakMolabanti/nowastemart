# WooCommerce Integration Plan (Single Site, Multi-Store)

> **Updated approach:** Use **WordPress Multisite subdirectories** (`https://superrmart.com/parramatta/`, etc.) — see **`woocommerce-multisite-integration.md`**. This file remains for the alternative (one WC shop + branch codes).

## Decision summary

| Layer | Role |
|-------|------|
| **WooCommerce (one site)** | POS-facing façade: catalog, stock, orders. POS integrates only with WC. |
| **Supermarket Marketplace DB** | Authoritative for per-store data, expiry batches, discounts, owner RBAC, customer mobile. |
| **Sync service** | WC ↔ DB bridge with store routing and expiry field mapping. |

**Constraint:** One WooCommerce site for all physical stores (not one site per store).

**New capability:** WooCommerce catalog includes an **expiry date** column (product meta or export column). Sync reads/writes it where appropriate; batch-level nuance still lives in our DB when one SKU has multiple lots.

---

## Architecture

```mermaid
flowchart TB
  subgraph stores [Physical stores]
    A[Store A - code BUR]
    B[Store B - code PAR]
  end

  subgraph pos [POS vendor]
    POS[POS terminals]
  end

  subgraph wc [Single WooCommerce site]
    WCCatalog[Products + expiry meta + stock]
    WCOrders[Orders + location meta]
  end

  subgraph platform [Supermarket Marketplace]
    API[.NET API]
    DB[(PostgreSQL)]
    Owner[Owner dashboard]
    Mobile[Customer mobile]
    Sync[WC sync jobs + webhooks]
  end

  A --> POS
  B --> POS
  POS --> WCCatalog
  POS --> WCOrders
  WCCatalog --> Sync
  WCOrders --> Sync
  Sync --> API
  API --> DB
  Sync -. optional publish .-> WCCatalog
  Owner --> API
  Mobile --> API
```

---

## Store routing (required for one WC site)

Every sale and (when applicable) every stock/expiry update must identify the branch.

### `Store.ExternalStoreCode`

| Field | Example | Used by |
|-------|---------|---------|
| `ExternalStoreCode` | `burwood`, `parramatta` | Order meta, product meta, POS |

### WooCommerce fields (contract with POS / WC admin)

| WC field | Purpose | Example |
|----------|---------|---------|
| Order meta `_location_code` | Route order lines to `StoreId` | `burwood` |
| Product meta `_location_code` | Product only sold at one branch (optional) | `burwood` |
| Product meta `_expiry_date` | Catalog expiry (ISO date) | `2026-08-15` |
| Product SKU | Primary key for sync | `1004` or `BUR-1004` |

**POS must set `_location_code` on every order.** Orders without it go to a **quarantine** queue (no default-store guessing).

### SKU strategy (choose with POS — document in Phase 0)

| Mode | WC catalog | When to use |
|------|------------|-------------|
| **Shared SKU** | One `1004` for chain; location on order meta | Same product list everywhere; POS sends branch on sale |
| **Prefixed SKU** | `BUR-1004`, `PAR-1004` on one site | POS pushes per-branch stock/expiry as separate WC products |

Plan supports **both**; implementation resolves `StoreId` from prefix and/or meta.

---

## Expiry date in WooCommerce

You confirmed an **extra expiry column** can exist in the WC catalog. Use it as the **façade copy** of expiry; our DB remains authoritative for alerts, discounts, and multi-lot edge cases.

### WooCommerce side

- **Admin / CSV column name (agree one):** `expiry_date` or `_expiry_date`
- **Format:** `YYYY-MM-DD` (ISO date)
- **Storage:** WooCommerce product meta (REST API: `meta_data` key `expiry_date`)
- **Who sets it:** POS on receive, owner in WC admin, or your outbound sync after owner confirms in dashboard

### Supermarket side

- `InventoryItem.ExpiryDate` (existing) — source of truth for:
  - Expiry alerts
  - Auto discount rules
  - Customer near-expiry listings
- Sync rule:
  - **Inbound:** WC `expiry_date` meta → create/update inventory batch for `(StoreId, Sku, LotNumber?)`
  - **Outbound (optional):** When owner sets expiry in dashboard → update WC product meta for POS visibility
- **Multiple lots same SKU:** If WC only has one expiry per product, use lot `WC-{date}` or `DEFAULT`; additional lots are **owner-only** in our app (SKU upload), not in WC.

---

## Data ownership matrix

| Data | WC (one site) | Our DB |
|------|---------------|--------|
| Product name, category, image, base price | Mirror | `Product` per `StoreId` (or shared catalog + store link) |
| SKU | Mirror | Unique per `(StoreId, Sku)` |
| Stock quantity | POS view / optional mirror | Sum of batches per store; authoritative |
| **Expiry date** | **Custom column / meta** | **`InventoryItem.ExpiryDate`** (authoritative) |
| Lot number | Optional meta `lot_number` | `InventoryItem.LotNumber` |
| Sales | Orders | `SaleEvent` per store |
| Near-expiry discount, damaged, campaigns | No | Yes |
| Slow-moving, trends, notifications | No | Yes |
| Customer cart / wishlist | No | Yes |

---

## Sync flows

### 1. Chain connection (admin once)

- Entity: `WooCommerceConnection` (singleton or env-based)
  - `SiteUrl`, `ConsumerKey`, `ConsumerSecret`, `WebhookSecret`, `LastCatalogSyncUtc`, `LastOrderSyncUtc`
- API: `POST /api/integrations/woocommerce/connect` (Admin)
- API: `POST /api/integrations/woocommerce/test`
- Store owner **does not** enter WC keys; only master admin.

### 2. Catalog + expiry inbound (scheduled + manual)

**Trigger:** Hangfire hourly + `POST .../sync-catalog`

For each WC product:

1. Resolve `StoreId` from `_location_code` and/or SKU prefix; if chain-wide SKU, replicate or use `StoreProduct` mapping table.
2. Upsert `Product` by `(StoreId, Sku)` — name, category, price, image, `IsActive`.
3. Read meta `expiry_date` (and optional `lot_number`, `stock_quantity`).
4. Upsert `InventoryItem`:
   - Match existing batch: same `StoreId` + `ProductId` + `ExpiryDate` + `LotNumber`, else create.
   - Set `Quantity` from WC stock **only if** reconciliation policy allows (see §5).
5. Log row result (created / updated / skipped / error).

**Initial load:** Your existing `wc-product-export-*.csv` can seed WC meta first, then sync pulls into DB.

### 3. Sales inbound (webhooks + polling)

**Webhook:** `POST /api/integrations/woocommerce/webhooks/order`

1. Verify WC signature.
2. Read order meta `_location_code` → `StoreId`.
3. For each line item: resolve SKU → `ProductId` for that store.
4. Insert `SaleEvent` with idempotency key `wc:{orderId}:{lineId}`.
5. Optionally decrement batch qty in DB (policy: FIFO by nearest expiry).

**Fallback:** Poll `GET /orders?after=...` every 15–30 min.

### 4. Outbound (optional, phase 4)

When owner updates expiry or discount in dashboard:

- `PATCH` WC product meta `expiry_date`, `stock_quantity` (chain or per-location SKU).
- Keeps POS/WC catalog aligned without POS calling our API.

### 5. Reconciliation

Daily job per store:

| Check | Action |
|-------|--------|
| WC `stock` vs sum(DB batches − reserved) | Flag owner if mismatch > threshold |
| WC `expiry_date` vs nearest batch expiry | Warn if different; suggest sync direction |
| Order quarantine > 0 | Admin notification |

---

## API surface (new)

| Method | Path | Role |
|--------|------|------|
| POST | `/api/integrations/woocommerce/connect` | Admin: save WC credentials |
| POST | `/api/integrations/woocommerce/test` | Admin: test REST |
| POST | `/api/integrations/woocommerce/sync-catalog` | Admin/Owner: pull products + expiry |
| POST | `/api/integrations/woocommerce/sync-orders` | Admin: backfill orders |
| POST | `/api/integrations/woocommerce/webhooks/order` | Public (signed): order events |
| GET | `/api/integrations/woocommerce/status` | Admin: last sync, errors, quarantine count |
| GET | `/api/integrations/woocommerce/quarantine` | Admin: orders missing store code |
| POST | `/api/inventory/upload-by-sku` | Owner: `Sku,Quantity,ExpiryDate,LotNumber` (no GUID) |

Existing inventory/POS endpoints remain for non-WC paths; WC becomes primary ingest when enabled.

---

## Database changes

| Change | Purpose |
|--------|---------|
| `Store.ExternalStoreCode` (string, unique) | Branch routing |
| `WooCommerceConnection` table | Single site credentials + cursors |
| `WooCommerceSyncLog` | Audit catalog/order sync |
| `QuarantinedWooCommerceOrder` | Orders without `_location_code` |
| `Product.Sku` index unique per `(StoreId, Sku)` | Upsert key |
| Optional `StoreProduct` | Which SKUs each store carries (chain catalog) |

No change to core expiry model — still `InventoryItem.ExpiryDate`.

---

## Owner dashboard

| Page | Who | Features |
|------|-----|----------|
| **Integrations** | Admin | WC URL, keys, webhook URL to copy, Test, Sync catalog, Sync orders |
| **Sync log** | Admin | Last run, failures, quarantine |
| **Stock / Expiry** | Owner (per store) | SKU + expiry editor; CSV upload by SKU; “pending WC expiry” queue |
| **Overview / Alerts / Analytics** | Owner | Unchanged; fed from synced `SaleEvent` + batches |

---

## Configuration (env)

```env
WooCommerce__SiteUrl=https://shop.example.com
WooCommerce__ConsumerKey=ck_...
WooCommerce__ConsumerSecret=cs_...
WooCommerce__WebhookSecret=...
WooCommerce__ExpiryMetaKey=expiry_date
WooCommerce__LocationMetaKey=_location_code
WooCommerce__LotMetaKey=lot_number
WooCommerce__DefaultExpiryDays=90
WooCommerce__SkuMode=Shared|Prefixed
```

---

## Phased delivery

### Phase 0 — Contract (3–5 days)

- [ ] Confirm POS writes `_location_code` on every WC order.
- [ ] Confirm expiry column name in WC (`expiry_date`) and format `YYYY-MM-DD`.
- [ ] Choose SKU mode: shared vs `STORE-SKU` prefixed.
- [ ] Document meta keys in email to POS + WC admin.

### Phase 1 — Foundation (1–2 weeks)

- [ ] Migration: `ExternalStoreCode`, `WooCommerceConnection`, sync logs
- [ ] WC REST client (products, orders, meta)
- [ ] Admin connect + test endpoints
- [ ] Catalog sync: product upsert by `(StoreId, Sku)` + read `expiry_date` meta → `InventoryItem`
- [ ] `POST /api/inventory/upload-by-sku` for owners

### Phase 2 — Sales (1 week)

- [ ] Order webhook + signature verification
- [ ] `SaleEvent` insert with store routing + idempotency
- [ ] Quarantine table + admin list
- [ ] Order polling fallback job

### Phase 3 — Owner UX (1–2 weeks)

- [ ] Integrations page (admin)
- [ ] Per-store expiry queue (WC expiry vs owner-confirmed)
- [ ] SKU-based CSV template download

### Phase 4 — Reconciliation & outbound (1 week)

- [ ] Stock/expiry mismatch reports
- [ ] Outbound: push owner-confirmed expiry/stock to WC meta
- [ ] Optional: auto discount meta to WC `sale_price`

### Phase 5 — Hardening

- [ ] Encrypt WC secrets at rest
- [ ] Rate limits on webhooks
- [ ] Integration tests (mock WC payloads)
- [ ] Runbook for POS/WC operators

---

## POS / WooCommerce checklist (send to vendor)

1. We use **one WooCommerce site** for all branches.
2. On **every order**, set order meta: `_location_code` = branch code (`burwood`, `parramatta`, …).
3. On **catalog / stock updates**, set product meta: `expiry_date` = `YYYY-MM-DD` (and `lot_number` if available).
4. SKUs must stay stable and match our export.
5. You do **not** need access to our database or JWT API — only WooCommerce keys/plugins you already support.

---

## CSV / export mapping (your WooCommerce export)

| WooCommerce export column | Maps to |
|---------------------------|---------|
| `SKU` | `Product.Sku` + store resolution |
| `Name` | `Product.Name` |
| `Regular price` | `Product.UnitPrice` |
| `Categories` | `Product.Category` |
| `Stock` | `InventoryItem.Quantity` (with reconciliation) |
| **`expiry_date`** (custom column) | `InventoryItem.ExpiryDate` |
| (new) `location_code` if added to export | `Store.ExternalStoreCode` |

---

## Risks and mitigations

| Risk | Mitigation |
|------|------------|
| Order missing store code | Quarantine + alert; never assign default store |
| One WC stock for many stores | Per-store stock only in DB; WC stock = sum or location SKU |
| One expiry in WC, multiple lots in shop | Additional lots only in our app; WC shows primary lot |
| Webhook duplicates | Idempotency keys on order lines |
| POS changes meta key names | Config-driven meta keys in env |

---

## Success criteria

- [ ] POS integrates only with WooCommerce; no direct POS → our API.
- [ ] All stores on one WC site; sales appear under correct `StoreId` in analytics.
- [ ] Expiry from WC catalog column flows into `InventoryItem` and drives expiry alerts.
- [ ] Owners manage stock by **SKU + expiry**, never by database GUID.
- [ ] Customer mobile and owner dashboard use our DB only (unchanged UX).

---

## Next implementation step

Start **Phase 1** in repo:

1. `Store.ExternalStoreCode` + admin UI to set codes per store  
2. `WooCommerceConnection` + catalog sync service reading `expiry_date` meta  
3. SKU-based inventory upload endpoint  

Reference this document for POS conversations and sprint breakdown.
