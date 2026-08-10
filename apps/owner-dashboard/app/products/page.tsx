"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { apiFetch, formatApiError, getAccessToken } from "../../lib/api";
import { formatAud } from "../../lib/currency";
import { ImageDropZone } from "../../components/images/ImageDropZone";

type StoreRow = { storeId?: string; StoreId?: string; name?: string; Name?: string };

type ProductRow = {
  productId?: string;
  ProductId?: string;
  sku?: string;
  Sku?: string;
  barcode?: string;
  Barcode?: string;
  name?: string;
  Name?: string;
  category?: string;
  Category?: string;
  unitPrice?: number;
  UnitPrice?: number;
  imageUrl?: string;
  ImageUrl?: string;
  stockOnHand?: number;
  StockOnHand?: number;
  maxDiscountPercent?: number;
  MaxDiscountPercent?: number;
  nearestExpiry?: string;
  NearestExpiry?: string;
  needsOwnerExpiry?: boolean;
  NeedsOwnerExpiry?: boolean;
};

type ProductListResponse = {
  totalCount?: number;
  TotalCount?: number;
  page?: number;
  Page?: number;
  pageSize?: number;
  PageSize?: number;
  items?: ProductRow[];
  Items?: ProductRow[];
};

const PLACEHOLDER =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240" viewBox="0 0 320 240"><rect fill="#1f2937" width="320" height="240"/><text x="50%" y="50%" fill="#94a3b8" font-family="Arial" font-size="14" text-anchor="middle" dominant-baseline="middle">No image</text></svg>'
  );

function productIdOf(p: ProductRow) {
  return p.productId ?? p.ProductId ?? "";
}

export default function ProductsPage() {
  const [token, setToken] = useState<string | null>(null);
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [storeId, setStoreId] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [outOfStockOnly, setOutOfStockOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [pageSize] = useState(24);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [uploadTarget, setUploadTarget] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    setToken(getAccessToken());
  }, []);

  useEffect(() => {
    if (!token) return;
    apiFetch("/api/stores").then(async (res) => {
      if (!res.ok) return;
      const json = (await res.json()) as StoreRow[];
      setStores(json);
      const first = json[0]?.storeId ?? json[0]?.StoreId;
      if (first) setStoreId(first);
    });
  }, [token]);

  const loadProducts = useCallback(async () => {
    if (!token || !storeId) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        storeId,
        page: String(page),
        pageSize: String(pageSize),
      });
      if (query) params.set("search", query);
      if (outOfStockOnly) params.set("outOfStockOnly", "true");

      const res = await apiFetch(`/api/products?${params.toString()}`);
      const body = (await res.json().catch(() => ({}))) as ProductListResponse;
      if (!res.ok) {
        setError((body as { title?: string }).title ?? `Failed to load products (${res.status})`);
        setProducts([]);
        setTotalCount(0);
        return;
      }

      setProducts(body.items ?? body.Items ?? []);
      setTotalCount(body.totalCount ?? body.TotalCount ?? 0);
    } catch {
      setError("Could not reach API.");
    } finally {
      setLoading(false);
    }
  }, [token, storeId, page, pageSize, query, outOfStockOnly]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  function onSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPage(1);
    setQuery(search.trim());
  }

  function startImageUpload(productId: string, productName: string) {
    if (!storeId || uploadingId) return;
    setUploadTarget({ id: productId, name: productName });
    setError(null);
  }

  function closeImageUpload() {
    if (uploadingId) return;
    setUploadTarget(null);
  }

  useEffect(() => {
    if (!uploadTarget) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [uploadTarget]);

  async function uploadProductImage(productId: string, file: File) {
    if (!productId || !storeId) return;

    setUploadingId(productId);
    setError(null);
    setStatus("Uploading photo…");

    try {
      const form = new FormData();
      form.append("file", file, file.name);

      const res = await apiFetch(`/api/products/${productId}/image?storeId=${encodeURIComponent(storeId)}`, {
        method: "POST",
        body: form,
      });
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setError(formatApiError(body, "Could not upload photo."));
        setStatus(null);
        return;
      }

      const imageUrl = String(body.imageUrl ?? body.ImageUrl ?? "");
      setProducts((prev) =>
        prev.map((p) =>
          productIdOf(p) === productId
            ? { ...p, imageUrl, ImageUrl: imageUrl }
            : p
        )
      );
      const wooMessage = String(body.wooCommerceMessage ?? body.WooCommerceMessage ?? "").trim();
      setStatus(wooMessage || "Photo saved to this product.");
      setUploadTarget(null);
    } catch {
      setError("Could not upload photo. Check your connection and try again.");
      setStatus(null);
    } finally {
      setUploadingId(null);
    }
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  if (!token) {
    return (
      <section>
        <h1 className="page-title">All Products</h1>
        <p className="page-sub">Login to browse synced catalog.</p>
        <Link className="btn" href="/login">Go to Login</Link>
      </section>
    );
  }

  return (
    <section>
      <h1 className="page-title">All Products</h1>
      <p className="page-sub">
        Browse your catalog — upload product photos, check stock, expiry, and discounts.
      </p>

      <div className="card" style={{ marginBottom: 16, display: "grid", gap: 12, maxWidth: 900 }}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <select className="input" style={{ maxWidth: 280 }} value={storeId} onChange={(e) => { setStoreId(e.target.value); setPage(1); }}>
            <option value="">Select store</option>
            {stores.map((s) => {
              const id = s.storeId ?? s.StoreId ?? "";
              return (
                <option key={id} value={id}>
                  {s.name ?? s.Name ?? id}
                </option>
              );
            })}
          </select>
          <form onSubmit={onSearchSubmit} style={{ display: "flex", gap: 8, flex: 1, minWidth: 240 }}>
            <input
              className="input"
              placeholder="Search EAN, name, or category"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button className="btn" type="submit">Search</button>
          </form>
        </div>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={outOfStockOnly}
            onChange={(e) => {
              setOutOfStockOnly(e.target.checked);
              setPage(1);
            }}
          />
          <span>
            <strong>Out of stock only</strong>
            <span className="muted"> — show products with 0 or negative stock</span>
          </span>
        </label>
        <p className="muted" style={{ margin: 0 }}>
          {loading ? "Loading…" : `${totalCount.toLocaleString()} product(s)`}
          {query ? ` matching “${query}”` : ""}
          {outOfStockOnly ? " · out of stock" : ""}
          {" · "}
          Click <strong>Upload photo</strong> / <strong>Change photo</strong>, then browse or drag an image
          (from your computer or a webpage).
          {" "}
          When WooCommerce is connected, the same photo is pushed to the matching product (by SKU/barcode).
        </p>
      </div>

      {error ? <div className="error card">{error}</div> : null}
      {status ? <div className="success card" style={{ marginBottom: 12 }}>{status}</div> : null}

      {!loading && products.length === 0 && !error ? (
        <div className="card">
          <p className="muted">
            {outOfStockOnly
              ? "No products with 0 or negative stock match this view."
              : "No products yet. Connect WooCommerce and run a sync first."}
          </p>
          {!outOfStockOnly ? (
            <Link className="btn" href="/integrations" style={{ display: "inline-block", marginTop: 12 }}>
              Go to WooCommerce
            </Link>
          ) : null}
        </div>
      ) : (
        <div className="product-grid">
          {products.map((p) => {
            const id = productIdOf(p);
            const code = p.barcode ?? p.Barcode ?? p.sku ?? p.Sku ?? "—";
            const name = p.name ?? p.Name ?? code;
            const category = p.category ?? p.Category ?? "";
            const price = p.unitPrice ?? p.UnitPrice ?? 0;
            const stock = p.stockOnHand ?? p.StockOnHand ?? 0;
            const discount = p.maxDiscountPercent ?? p.MaxDiscountPercent ?? 0;
            const expiry = p.nearestExpiry ?? p.NearestExpiry;
            const needsExpiry = p.needsOwnerExpiry ?? p.NeedsOwnerExpiry ?? false;
            const imageUrl = p.imageUrl ?? p.ImageUrl;
            const uploading = uploadingId === id;

            return (
              <article key={id} className="product-card">
                <div className="product-image-wrap">
                  <img
                    src={imageUrl || PLACEHOLDER}
                    alt={name}
                    className="product-image"
                    loading="lazy"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = PLACEHOLDER;
                    }}
                  />
                  {discount > 0 ? <span className="product-badge">-{discount}%</span> : null}
                  {needsExpiry ? <span className="product-badge warn">Set expiry</span> : null}
                  <button
                    type="button"
                    className="product-upload-btn"
                    disabled={uploading || !storeId}
                    onClick={() => startImageUpload(id, name)}
                  >
                    {uploading ? "Uploading…" : imageUrl ? "Change photo" : "Upload photo"}
                  </button>
                </div>
                <div className="product-body">
                  <div className="product-sku">EAN {code}</div>
                  <h3 className="product-name">{name}</h3>
                  <div className="product-meta">{category}</div>
                  <div className="product-row">
                    <span className="product-price">{formatAud(price)}</span>
                    <span className="muted">Stock {stock}</span>
                  </div>
                  {expiry && !needsExpiry ? (
                    <div className="product-meta">Expiry {expiry}</div>
                  ) : needsExpiry ? (
                    <Link className="product-link" href="/inventory">Add expiry in Inventory →</Link>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {totalPages > 1 ? (
        <div className="card" style={{ marginTop: 16, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <button className="btn" type="button" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>
            Previous
          </button>
          <span className="muted">
            Page {page} of {totalPages}
          </span>
          <button className="btn" type="button" disabled={page >= totalPages || loading} onClick={() => setPage((p) => p + 1)}>
            Next
          </button>
        </div>
      ) : null}

      {uploadTarget && typeof document !== "undefined"
        ? createPortal(
            <div
              className="modal-overlay"
              role="dialog"
              aria-modal="true"
              aria-labelledby="product-photo-upload-title"
              onClick={closeImageUpload}
            >
              <div className="modal-card" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
                <h3 id="product-photo-upload-title">
                  {uploadingId === uploadTarget.id ? "Uploading…" : "Add product photo"}
                </h3>
                <p className="muted" style={{ marginTop: 0 }}>
                  {uploadTarget.name}
                </p>
                <ImageDropZone
                  busy={uploadingId === uploadTarget.id}
                  disabled={!storeId}
                  label="Drop photo here"
                  hint="Browse or drag from your computer or a webpage"
                  onError={(message) => {
                    setError(message);
                    setStatus(null);
                  }}
                  onFile={(file) => void uploadProductImage(uploadTarget.id, file)}
                />
                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn"
                    disabled={uploadingId === uploadTarget.id}
                    onClick={closeImageUpload}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </section>
  );
}
