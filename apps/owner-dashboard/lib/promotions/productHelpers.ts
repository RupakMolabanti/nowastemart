import type { ProductRow, StoreRow } from "./types";

export function productId(p: ProductRow) {
  return p.productId ?? p.ProductId ?? "";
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

export function formatValidUntil(dateIso: string | null | undefined): string {
  if (!dateIso) {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toLocaleDateString("en-AU");
  }
  const d = new Date(dateIso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-AU");
}

export function parseOptionalPrice(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) && n > 0 ? n : null;
}
