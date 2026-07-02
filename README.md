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
| Database | PostgreSQL `nwm-postgres-prod` / `nowastemart` | — |
| Storage | Blob `nowastemartstorage` | `poster-backgrounds`, `product-images`, `pos-inbox` |

Deployments run via GitHub Actions (`.github/workflows/`). The dashboard build must set `NEXT_PUBLIC_API_BASE_URL=https://api.nowastemart.com` at build time.

Database migration from Neon: `scripts/migrate-neon-to-azure.ps1`