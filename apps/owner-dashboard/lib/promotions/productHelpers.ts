import type { ProductRow, StoreRow } from "./types";

export function productId(p: ProductRow) {
  return p.productId ?? p.ProductId ?? "";
}

/** Prefer cleaned customer title for posters; fall back to POS name. */
export function productPosterName(p: ProductRow) {
  const display = (p.displayName ?? p.DisplayName ?? "").trim();
  if (display) return display;
  return (p.name ?? p.Name ?? "").trim();
}

export function storeId(s: StoreRow) {
  return s.storeId ?? s.StoreId ?? "";
}

export function formatStoreAddress(store: StoreRow | null): string {
  if (!store) return "";
  const parts = [
    store.addressLine1 ?? store.AddressLine1,
    store.city ?? store.City,
    store.postalCode ?? store.PostalCode,
  ].filter(Boolean);
  return parts.join(", ");
}

export function suggestedSalePrice(unitPrice: number, maxDiscountPercent: number): number | null {
  if (!Number.isFinite(unitPrice) || unitPrice <= 0 || maxDiscountPercent <= 0) {
    return null;
  }
  const sale = unitPrice * (1 - maxDiscountPercent / 100);
  return Math.round(sale * 100) / 100;
}

/** HTML date input value (yyyy-MM-dd). */
export function formatValidUntil(dateIso: string | null | undefined): string {
  const d = dateIso ? new Date(dateIso) : (() => {
    const next = new Date();
    next.setDate(next.getDate() + 14);
    return next;
  })();
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Poster / AI display string (en-AU). */
export function formatValidUntilDisplay(yyyyMmDd: string | null | undefined): string {
  const raw = (yyyyMmDd ?? "").trim();
  if (!raw) return "";
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T12:00:00` : raw;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("en-AU");
}

export function parseOptionalPrice(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) && n > 0 ? n : null;
}
