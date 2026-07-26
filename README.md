# Supermarket Expiry-Discount Marketplace

.NET 9 Web API backend using Clean Architecture, CQRS, MediatR, EF Core, and PostgreSQL.

## Structure

```
src/
  API/
  Application/
  Domain/
  Infrastructure/
apps/
  owner-dashboard/
  customer-mobile/
  www/                 # apex marketing one-pager (nowastemart.com)
```

## Local setup

1. Copy `.env.example` values to your local environment (or set env vars directly).
2. Set `ConnectionStrings__DefaultConnection` to a PostgreSQL connection string (local or Azure).
3. Run from repo root:

```bash
npm run dev
```

This starts API + owner dashboard + customer mobile together.

## API quick links

- Swagger: `http://localhost:5080/swagger`
- Health: `GET /api/health`

## Free-first operations

- POS inbox: local folder `C:/SupermarketMarketplace/pos-inbox` in dev; Azure Blob container `pos-inbox` in production
- POS sales file naming: `<store-guid>_sales.csv`
- Scheduled POS sync runs every 30 minutes via Hangfire
- WhatsApp is intentionally on hold
- Email campaigns use SMTP settings

## Production (Azure)

| Component | Resource | URL |
|-----------|----------|-----|
| API | App Service `nowastemart-api` | https://api.nowastemart.com |
| Owner dashboard | Static Web App `nowastemart-manager` | https://manager.nowastemart.com |
| Marketing (apex) | Static Web App `nowastemart-www` (source `apps/www`) | https://nowastemart.com |
| Database | PostgreSQL `nwm-postgres-prod` / `nowastemart` | — |
| Storage | Blob `nowastemartstorage` | `poster-backgrounds`, `product-images`, `pos-inbox` |

Deployments run via GitHub Actions (`.github/workflows/`). The dashboard build must set `NEXT_PUBLIC_API_BASE_URL=https://api.nowastemart.com` at build time. Apex marketing deploys from `apps/www` via `.github/workflows/azure-static-web-apps-www.yml` (secret `AZURE_STATIC_WEB_APPS_API_TOKEN_WWW`). Create the SWA with `scripts/create-www-static-web-app.ps1`, then add the custom domain `nowastemart.com` / `www` in Azure. Set App Store / Play URLs in `apps/www/config.js` when the customer app is public.

Database migration from Neon: `scripts/migrate-neon-to-azure.ps1`