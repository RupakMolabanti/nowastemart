# WooCommerce Multisite Integration Plan (Subdirectory per Branch)

> **Current approach (Mar 2026):** Single WooCommerce site at **`https://superrmart.com/`** (not multisite). Each store owner who uses WordPress gets a **per-store WC connection**; on login they only see **their** store data in our app. Multisite subfolders are **not** used — see **`woocommerce-single-site-integration.md`** for branch-code routing if multiple physical stores share one WC site later.

## Decision (locked — superseded for multisite paths)

| Item | Choice |
|------|--------|
| Domain | `https://superrmart.com` |
| Branch URLs | `https://superrmart.com/burwood/`, `https://superrmart.com/parramatta/`, … |
| WordPress setup | **Multisite — subdirectories** (not separate domains) |
| POS integration | Each vendor → **their subsite URL** + Consumer key/secret for **that** subsite |
| Branch codes on orders | **Not required** (orders live on the correct subsite) |
| Supermarket DB | **Authoritative** for expiry batches, discounts, owner RBAC, mobile |
| Owners | **Admin-provisioned**; login shows only their store(s) |

Supersedes branch-code routing in `woocommerce-single-site-integration.md` for POS/store identification. Expiry meta and sync concepts still apply **per subsite**.

---

## Architecture

```mermaid
flowchart TB
  subgraph branches [Physical branches]
    B1[Burwood]
    B2[Parramatta]
  end

  subgraph wp [WordPress Multisite on superrmart.com]
    S1["/burwood/ WC shop"]
    S2["/parramatta/ WC shop"]
  end

  subgraph pos [POS vendors]
    PA[POS A]
    PB[POS B]
  end

  subgraph app [Supermarket Marketplace]
    Sync[WC multisite sync]
    API[.NET API]
    DB[(PostgreSQL)]
    Owner[Owner dashboard]
    Mobile[Customer mobile]
  end

  B1 --> PA
  B2 --> PB
  PA --> S1
  PB --> S2
  S1 --> Sync
  S2 --> Sync
  Sync --> API
  API --> DB
  Owner --> API
  Mobile --> API
```

---

## URL ↔ your database

Each `Store` row in PostgreSQL maps to **one subsite**:

| Store field | Example |
|-------------|---------|
| `Name` | Parramatta |
| `ExternalStoreCode` | `parramatta` (URL slug — not sent on every order) |
| `WooCommerceSiteUrl` | `https://superrmart.com/parramatta/` |
| `OwnerId` | Provisioned by admin |

Sync and POS use **`WooCommerceSiteUrl`** (or slug) to know which WC shop to call.

---

## What each party does

### You / IT (WordPress)

1. Enable **WordPress Multisite** (subdirectory install) on hosting that supports it.
2. Create subsites: `/burwood/`, `/parramatta/`, …
3. Enable **WooCommerce** on each subsite (Network activate + subsite setup).
4. Add **`expiry_date`** product meta on each subsite catalog.
5. Create **REST API keys per subsite** (POS + one private key for Supermarket sync per subsite, or network strategy — see Phase 1).
6. Configure **webhooks per subsite** (order created → your API, include subsite id in payload or separate endpoint).

### POS vendors

Per branch, provide:

| Item | Example |
|------|---------|
| Site URL | `https://superrmart.com/parramatta/` |
| Consumer key / secret | Generated on **that** subsite |
| Expiry | Set `expiry_date` when updating products (same on all subsites) |

**Do not** use root `https://superrmart.com/` only unless that subsite is actually that branch.

**Do not** need `_location_code` if POS is locked to the correct subsite URL.

### Supermarket platform (dev)

1. Admin creates **Owner** + **Store** with `WooCommerceSiteUrl` per branch.
2. **Multisite sync service** loops stores → pull catalog + orders from each subsite REST API.
3. Map WC product SKU + expiry → `Product` + `InventoryItem` for that `StoreId`.
4. Owner dashboard unchanged (scoped by `OwnerId`); optional Integrations page shows per-subsite sync status.

### Store owners

- Login only to **your** dashboard (not WordPress).
- See **their** store data only (already supported via `Store.OwnerId`).

---

## WooCommerce.com subscription

| Setup | Licenses |
|-------|----------|
| **Free WooCommerce core** on each subsite | No extra subscription per branch |
| **Paid** extension from WooCommerce.com on **each** subsite | Typically **one subscription per subsite URL** ([FAQ](https://woocommerce.com/document/frequently-asked-questions/)) |

Your existing **single-site** subscription covers only the URL it is **connected** to (often root). Subsites like `/parramatta/` may need their own keys for paid plugins.

---

## Database changes (Supermarket app)

| Change | Purpose |
|--------|---------|
| `Store.ExternalStoreCode` | Slug: `parramatta`, `burwood` |
| `Store.WooCommerceSiteUrl` | Full subsite base URL |
| `WooCommerceConnection` | Optional global network creds OR one row per subsite |
| `WooCommerceSyncLog` | Per-store sync audit |
| SKU-based inventory upload | Owners never use GUIDs |

---

## API surface (to build)

| Method | Path | Notes |
|--------|------|-------|
| POST | `/api/integrations/woocommerce/sites` | Admin: link `StoreId` + subsite URL + keys |
| POST | `/api/integrations/woocommerce/sites/{storeId}/sync-catalog` | Pull products + `expiry_date` |
| POST | `/api/integrations/woocommerce/sites/{storeId}/sync-orders` | Backfill orders |
| POST | `/api/integrations/woocommerce/webhooks/order` | Body includes subsite slug or store id |
| GET | `/api/integrations/woocommerce/status` | Per-subsite last sync |
| POST | `/api/inventory/upload-by-sku` | Owner: `Sku,Quantity,ExpiryDate,LotNumber` |

---

## Phased delivery

### Phase 0 — WordPress multisite (you / IT)

- [ ] Confirm hosting supports WP Multisite subdirectories.
- [ ] Create subsites for each branch (table below).
- [ ] WooCommerce active on each subsite.
- [ ] Confirm `https://superrmart.com/parramatta/` loads WC shop (admin + shop).
- [ ] Ask each POS: confirm integration with **full subsite URL**, not root only.

### Phase 1 — POS credentials & catalog

- [ ] Per subsite: REST API keys → give to POS vendor for that branch.
- [ ] Per subsite: Supermarket-sync key → server env only.
- [ ] Add `expiry_date` to products on each subsite.
- [ ] Import or copy catalog per branch (same SKUs allowed; separate WC product rows per subsite).

### Phase 2 — Supermarket provisioning

- [ ] Admin table: owner email, store name, slug, `WooCommerceSiteUrl`.
- [ ] Dev: create User + Store rows (no owner self-create store).
- [ ] Disable public owner register when ready.

### Phase 3 — Sync service (dev)

- [ ] Catalog sync per `Store.WooCommerceSiteUrl`.
- [ ] Order sync / webhooks per subsite → `SaleEvent` with `StoreId` (no branch meta).
- [ ] Idempotency: `wc:{subsite}:{orderId}:{lineId}`.

### Phase 4 — Dashboard & operations

- [ ] Admin: Integrations — subsite list, sync now, errors.
- [ ] Owner: SKU + expiry upload; existing alerts/analytics per store.
- [ ] Test: sale on `/parramatta/` → only Parramatta owner sees it.

### Phase 5 — Production

- [ ] Production multisite + keys + webhooks.
- [ ] POS go-live per branch with **their** URL.
- [ ] Monitor sync logs daily for first 2 weeks.

---

## Branch onboarding table (fill in)

| Store name | URL slug | Full URL | Owner email | POS vendor |
|------------|----------|----------|-------------|------------|
| Burwood | `burwood` | `https://superrmart.com/burwood/` | | |
| Parramatta | `parramatta` | `https://superrmart.com/parramatta/` | | |
| … | | | | |

---

## POS email template

> Branch: **Parramatta**  
> WooCommerce URL (use this exact base URL): **https://superrmart.com/parramatta/**  
> Consumer key: `ck_…`  
> Consumer secret: `cs_…`  
> Please set product **expiry_date** (YYYY-MM-DD) when updating stock.  
> Do not use the root homepage URL for this location.

---

## Risks

| Risk | Mitigation |
|------|------------|
| POS only supports root domain | That POS cannot use multisite paths; use single-site + branch codes instead |
| Duplicate catalog maintenance | Sync from one master subsite or CSV import per subsite |
| Paid WC plugin on all subsites | Budget licenses per subsite URL |
| Empty subsite (`/parramatta/` blank) | Finish WC setup wizard on that subsite |

---

## Success criteria

- [ ] Each branch POS uses **its** `https://superrmart.com/{slug}/` URL + keys.
- [ ] Sales appear only under the correct `StoreId` in your app without `_location_code`.
- [ ] Expiry from WC `expiry_date` flows into `InventoryItem` per store.
- [ ] Owners log in and see only their branch.
- [ ] Customer mobile uses your API/DB, not WordPress theme.

---

## Related docs

- Legacy single-site + branch codes: `woocommerce-single-site-integration.md`
- Auth/RBAC/commerce: `auth_rbac_commerce_rollout` plan
