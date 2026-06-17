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

## Neon-first local setup

1. Copy `.env.example` values to your local environment (or set env vars directly).
2. Set `ConnectionStrings__DefaultConnection` to your Neon connection string.
3. Run from repo root:

```bash
npm run dev
```

This starts API + owner dashboard + customer mobile together.

## API quick links

- Swagger: `http://localhost:5080/swagger`
- Health: `GET /api/health`

## Free-first operations

- POS inbox folder: `C:/SupermarketMarketplace/pos-inbox`
- POS sales file naming: `<store-guid>_sales.csv`
- Scheduled POS sync runs every 30 minutes via Hangfire
- WhatsApp is intentionally on hold
- Email campaigns use SMTP settings

## Deployment targets

- Owner dashboard: Vercel
- Backend API: Render free tier
- Database: Neon PostgreSQL
- Storage: Cloudinary