# WordPress / WooCommerce stock sync — how it works

Your app pulls **product stock, price, SKU, and expiry** from each store's WordPress/WooCommerce site using the **WooCommerce REST API**.

## Flow

```text
WordPress/WooCommerce  →  GET /wp-json/wc/v3/products  →  Supermarket API sync  →  Products + Inventory in PostgreSQL
```

Each **Store** in your app can have one **WooCommerce connection** (subsite URL + REST keys).

## WordPress setup (store owner / admin)

1. WooCommerce installed on the subsite, e.g. `https://superrmart.com/parramatta/`
2. **WooCommerce → Settings → Advanced → REST API → Add key** (Read)
3. Add product custom meta **`expiry_date`** (YYYY-MM-DD) on catalog
4. Products must have a **SKU**

## Connect in owner dashboard

1. Login → **WooCommerce** (Integrations)
2. Select store
3. Enter site URL, Consumer key, Consumer secret
4. **Connect** → **Sync stock now**

Stock sync also runs **hourly** via Hangfire for all connected stores.

## API (for admins / scripts)

| Method | Path |
|--------|------|
| POST | `/api/integrations/woocommerce/connect` |
| POST | `/api/integrations/woocommerce/stores/{storeId}/test` |
| POST | `/api/integrations/woocommerce/stores/{storeId}/sync-catalog` |
| GET | `/api/integrations/woocommerce/stores/{storeId}` |
| POST | `/api/integrations/woocommerce/sync-all` (Admin) |

### Connect body example

```json
{
  "storeId": "guid-of-store",
  "siteUrl": "https://superrmart.com/parramatta/",
  "consumerKey": "ck_...",
  "consumerSecret": "cs_...",
  "expiryMetaKey": "expiry_date"
}
```

## What gets synced

| WooCommerce | Your DB |
|-------------|---------|
| `sku` | `Product.Sku` |
| `name`, `price`, categories, image | `Product` |
| `stock_quantity` | `InventoryItem.Quantity` (lot `WC-SYNC`) |
| meta `expiry_date` | `InventoryItem.ExpiryDate` (or +90 days default) |

See also: `woocommerce-multisite-integration.md`
