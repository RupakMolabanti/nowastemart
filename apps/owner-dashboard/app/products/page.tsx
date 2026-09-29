"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { apiFetch, formatApiError, getAccessToken } from "../../lib/api";
import { formatAud } from "../../lib/currency";
import { ImageDropZone } from "../../components/images/ImageDropZone";
import { PageHeader } from "../../components/layout/PageHeader";
import { EmptyState } from "../../components/ui/EmptyState";
import { StatusBanner } from "../../components/ui/StatusBanner";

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
  isInStock?: boolean;
  IsInStock?: boolean;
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

type CategoryGroup = {
  name: string;
  Name?: string;
  subcategories: string[];
  Subcategories?: string[];
};

type CategoriesResponse = {
  groups?: CategoryGroup[];
  Groups?: CategoryGroup[];
};

const CAT_SEP = " / ";

function normalizeGroups(raw: CategoryGroup[]): { name: string; subcategories: string[] }[] {
  return raw
    .map((g) => {
      const name = (g.name ?? g.Name ?? "").trim();
      const subs = (g.subcategories ?? g.Subcategories ?? []).map((s) => s.trim()).filter(Boolean);
      // Leaf departments (Rice, Pooja Items, …) ship with an empty subcategory list —
      // keep them and use the department name as the only option.
      return { name, subcategories: subs.length > 0 ? subs : name ? [name] : [] };
    })
    .filter((g) => g.name);
}

function formatCategory(parent: string, sub: string) {
  const p = parent.trim();
  const s = sub.trim();
  if (!p) return "General";
  if (!s || s.toLowerCase() === p.toLowerCase()) return p;
  return `${p}${CAT_SEP}${s}`;
}

function parseCategory(
  raw: string,
  groups: { name: string; subcategories: string[] }[]
): { parent: string; sub: string } {
  const value = (raw || "").trim() || "General";
  const idx = value.indexOf(CAT_SEP);
  if (idx > 0) {
    return { parent: value.slice(0, idx).trim(), sub: value.slice(idx + CAT_SEP.length).trim() || "General" };
  }
  for (const g of groups) {
    const hit = g.subcategories.find((s) => s.toLowerCase() === value.toLowerCase());
    if (hit) return { parent: g.name, sub: hit };
    if (g.name.toLowerCase() === value.toLowerCase()) {
      return { parent: g.name, sub: g.subcategories[0] ?? "General" };
    }
  }
  return { parent: "General", sub: value };
}

const PLACEHOLDER =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240" viewBox="0 0 320 240"><rect fill="#E2E8F0" width="320" height="240"/><text x="50%" y="50%" fill="#64748B" font-family="Arial" font-size="14" text-anchor="middle" dominant-baseline="middle">No image</text></svg>'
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
  const [stockFilter, setStockFilter] = useState<"all" | "in" | "out">("all");
  const [page, setPage] = useState(1);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [pageSize] = useState(24);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [uploadTarget, setUploadTarget] = useState<{ id: string; name: string } | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [savingEditId, setSavingEditId] = useState<string | null>(null);
  const [categoryDrafts, setCategoryDrafts] = useState<Record<string, string>>({});
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, string>>({});
  const [newName, setNewName] = useState("");
  const [newParent, setNewParent] = useState("General");
  const [newSub, setNewSub] = useState("General");
  const [newPrice, setNewPrice] = useState("0");
  const [newBarcode, setNewBarcode] = useState("");
  const [creating, setCreating] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [categoryGroups, setCategoryGroups] = useState<{ name: string; subcategories: string[] }[]>([
    { name: "General", subcategories: ["General"] },
  ]);
  const searchRef = useRef<HTMLInputElement>(null);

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

  useEffect(() => {
    if (!token || !storeId) return;
    let cancelled = false;
    (async () => {
      const res = await apiFetch(`/api/products/categories?storeId=${encodeURIComponent(storeId)}`);
      if (!res.ok || cancelled) return;
      const body = (await res.json().catch(() => ({}))) as CategoriesResponse | string[];
      if (Array.isArray(body)) {
        // Legacy flat list fallback
        if (!cancelled) {
          setCategoryGroups([{ name: "General", subcategories: ["General", ...body.filter((c) => c !== "General")] }]);
        }
        return;
      }
      const groups = normalizeGroups(body.groups ?? body.Groups ?? []);
      if (!cancelled) {
        setCategoryGroups(groups.length > 0 ? groups : [{ name: "General", subcategories: ["General"] }]);
      }
    })().catch(() => {
      if (!cancelled) setCategoryGroups([{ name: "General", subcategories: ["General"] }]);
    });
    return () => {
      cancelled = true;
    };
  }, [token, storeId]);

  const newSubOptions = useMemo(() => {
    const g = categoryGroups.find((x) => x.name === newParent);
    return g?.subcategories ?? ["General"];
  }, [categoryGroups, newParent]);

  useEffect(() => {
    if (!newSubOptions.includes(newSub)) {
      setNewSub(newSubOptions[0] ?? "General");
    }
  }, [newSubOptions, newSub]);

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
      if (stockFilter === "out") params.set("outOfStockOnly", "true");
      if (stockFilter === "in") params.set("inStockOnly", "true");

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
  }, [token, storeId, page, pageSize, query, stockFilter]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    setSelectedIds([]);
  }, [storeId, page, query, stockFilter]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      const editable = tag === "input" || tag === "textarea" || tag === "select" || (e.target as HTMLElement)?.isContentEditable;
      if (e.key === "Escape") {
        setSelectedIds([]);
        return;
      }
      if (e.key === "/" && !editable) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const pageIds = useMemo(() => products.map(productIdOf).filter(Boolean), [products]);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
  const somePageSelected = pageIds.some((id) => selectedIds.includes(id));

  function toggleSelectAll() {
    if (allPageSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  }

  function toggleSelectOne(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function bulkSetAvailability(isInStock: boolean) {
    if (!storeId || selectedIds.length === 0) return;
    setBulkBusy(true);
    setError(null);
    setStatus(null);
    let ok = 0;
    let fail = 0;
    for (const id of selectedIds) {
      try {
        const res = await apiFetch(
          `/api/products/${id}/availability?storeId=${encodeURIComponent(storeId)}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ isInStock }),
          }
        );
        if (!res.ok) {
          fail += 1;
          continue;
        }
        ok += 1;
      } catch {
        fail += 1;
      }
    }
    await loadProducts();
    setSelectedIds([]);
    setBulkBusy(false);
    if (fail === 0) {
      setStatus(`Updated ${ok} product${ok === 1 ? "" : "s"} to ${isInStock ? "in stock" : "out of stock"}.`);
    } else {
      setError(`Updated ${ok}, failed ${fail}. Try again for remaining items.`);
      if (ok > 0) setStatus(`Partially updated ${ok} product${ok === 1 ? "" : "s"}.`);
    }
  }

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

  async function createSimpleProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!storeId || !newName.trim()) {
      setError("Enter a product name.");
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/products/simple?storeId=${encodeURIComponent(storeId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          category: formatCategory(newParent, newSub),
          unitPrice: Number(newPrice) || 0,
          barcode: newBarcode.trim() || null,
          isInStock: true,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(formatApiError(body as Record<string, unknown>, `Could not add product (${res.status})`));
        return;
      }
      setNewName("");
      setNewBarcode("");
      setNewPrice("0");
      setNewParent("General");
      setNewSub("General");
      setStatus("Product added — marked in stock by default.");
      setPage(1);
      await loadProducts();
    } catch {
      setError("Could not add product.");
    } finally {
      setCreating(false);
    }
  }

  async function setAvailability(productId: string, isInStock: boolean) {
    if (!storeId || !productId) return;
    setTogglingId(productId);
    setError(null);
    try {
      const res = await apiFetch(
        `/api/products/${productId}/availability?storeId=${encodeURIComponent(storeId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isInStock }),
        }
      );
      const body = (await res.json().catch(() => ({}))) as ProductRow;
      if (!res.ok) {
        setError(formatApiError(body as Record<string, unknown>, `Could not update stock (${res.status})`));
        return;
      }
      setProducts((prev) =>
        prev.map((p) =>
          productIdOf(p) === productId
            ? {
                ...p,
                ...body,
                isInStock: body.isInStock ?? body.IsInStock ?? isInStock,
                IsInStock: body.isInStock ?? body.IsInStock ?? isInStock,
                stockOnHand: body.stockOnHand ?? body.StockOnHand ?? (isInStock ? 1 : 0),
                StockOnHand: body.stockOnHand ?? body.StockOnHand ?? (isInStock ? 1 : 0),
              }
            : p
        )
      );
      setStatus(isInStock ? "Marked in stock." : "Marked out of stock.");
    } catch {
      setError("Could not update stock status.");
    } finally {
      setTogglingId(null);
    }
  }

  async function saveProductEdits(productId: string) {
    if (!storeId || !productId) return;
    const product = products.find((p) => productIdOf(p) === productId);
    if (!product) return;

    const currentCategory = product.category ?? product.Category ?? "";
    const currentQty = product.stockOnHand ?? product.StockOnHand ?? 0;
    const nextCategory = (categoryDrafts[productId] ?? currentCategory).trim();
    const qtyRaw = qtyDrafts[productId];
    const nextQty = qtyRaw != null && qtyRaw !== "" ? Number(qtyRaw) : currentQty;

    const categoryChanged = nextCategory !== currentCategory;
    const qtyChanged = qtyRaw != null && qtyRaw !== "" && Number.isFinite(nextQty) && nextQty !== currentQty;

    if (!categoryChanged && !qtyChanged) {
      setStatus("No changes to save.");
      return;
    }
    if (qtyChanged && (!Number.isFinite(nextQty) || nextQty < 0 || !Number.isInteger(nextQty))) {
      setError("Quantity must be a whole number ≥ 0.");
      return;
    }

    setSavingEditId(productId);
    setError(null);
    try {
      const payload: { category?: string; quantity?: number } = {};
      if (categoryChanged) payload.category = nextCategory || "General";
      if (qtyChanged) payload.quantity = nextQty;

      const res = await apiFetch(
        `/api/products/${productId}?storeId=${encodeURIComponent(storeId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const body = (await res.json().catch(() => ({}))) as ProductRow;
      if (!res.ok) {
        setError(formatApiError(body as Record<string, unknown>, `Could not save product (${res.status})`));
        return;
      }
      setProducts((prev) =>
        prev.map((p) =>
          productIdOf(p) === productId
            ? {
                ...p,
                ...body,
                category: body.category ?? body.Category ?? nextCategory,
                Category: body.category ?? body.Category ?? nextCategory,
                stockOnHand: body.stockOnHand ?? body.StockOnHand ?? nextQty,
                StockOnHand: body.stockOnHand ?? body.StockOnHand ?? nextQty,
                isInStock: body.isInStock ?? body.IsInStock ?? (body.stockOnHand ?? body.StockOnHand ?? nextQty) > 0,
                IsInStock: body.isInStock ?? body.IsInStock ?? (body.stockOnHand ?? body.StockOnHand ?? nextQty) > 0,
              }
            : p
        )
      );
      setCategoryDrafts((prev) => {
        const next = { ...prev };
        delete next[productId];
        return next;
      });
      setQtyDrafts((prev) => {
        const next = { ...prev };
        delete next[productId];
        return next;
      });
      setStatus("Product updated.");
    } catch {
      setError("Could not save product changes.");
    } finally {
      setSavingEditId(null);
    }
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  if (!token) {
    return (
      <section>
        <PageHeader title="Products" subtitle="Sign in to browse your catalog." />
        <Link className="btn" href="/login">
          Go to Login
        </Link>
      </section>
    );
  }

  return (
    <section>
      <PageHeader
        title="Products"
        subtitle="Search, stock status, and photos — dense catalog console."
        actions={
          <button type="button" className="btn" onClick={() => setShowAdd((v) => !v)}>
            {showAdd ? "Hide add form" : "Add product"}
          </button>
        }
      />

      {showAdd ? (
        <form className="panel" onSubmit={(e) => void createSimpleProduct(e)} style={{ marginBottom: 12 }}>
          <h2>Add product</h2>
          <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
            <label>
              Name
              <input
                className="input"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
                placeholder="e.g. Full cream milk 2L"
              />
            </label>
            <label>
              Department
              <select
                className="input"
                value={newParent}
                onChange={(e) => {
                  const parent = e.target.value;
                  setNewParent(parent);
                  const subs =
                    categoryGroups.find((g) => g.name === parent)?.subcategories ?? ["General"];
                  setNewSub(subs[0] ?? "General");
                }}
              >
                {categoryGroups.map((g) => (
                  <option key={g.name} value={g.name}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Category
              <select className="input" value={newSub} onChange={(e) => setNewSub(e.target.value)}>
                {(newSubOptions.includes(newSub) ? newSubOptions : [newSub, ...newSubOptions]).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Price (A$)
              <input
                className="input"
                type="number"
                min={0}
                step={0.01}
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
              />
            </label>
            <label>
              Barcode (optional)
              <input
                className="input"
                value={newBarcode}
                onChange={(e) => setNewBarcode(e.target.value)}
                placeholder="EAN"
              />
            </label>
          </div>
          <div style={{ marginTop: 10 }}>
            <button className="btn" type="submit" disabled={creating || !storeId}>
              {creating ? "Adding…" : "Add to catalog"}
            </button>
          </div>
        </form>
      ) : null}

      <form className="toolbar" onSubmit={onSearchSubmit}>
        <select
          className="input"
          value={storeId}
          onChange={(e) => {
            setStoreId(e.target.value);
            setPage(1);
          }}
        >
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
        <input
          ref={searchRef}
          className="input"
          placeholder="Search EAN, name, category (/)"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ flex: 1, minWidth: 200, maxWidth: 360 }}
        />
        <button className="btn" type="submit">
          Search
        </button>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
          <input
            type="checkbox"
            checked={stockFilter === "in"}
            onChange={(e) => {
              setStockFilter(e.target.checked ? "in" : "all");
              setPage(1);
            }}
          />
          In stock
        </label>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
          <input
            type="checkbox"
            checked={stockFilter === "out"}
            onChange={(e) => {
              setStockFilter(e.target.checked ? "out" : "all");
              setPage(1);
            }}
          />
          Out of stock
        </label>
        <span className="muted" style={{ fontSize: 12 }}>
          {loading ? "Loading…" : `${totalCount.toLocaleString()} product(s)`}
        </span>
      </form>

      {error ? <StatusBanner tone="error">{error}</StatusBanner> : null}
      {status ? <StatusBanner tone="success">{status}</StatusBanner> : null}

      {selectedIds.length > 0 ? (
        <div className="bulk-bar">
          <span className="bulk-bar-count">{selectedIds.length} selected</span>
          <button type="button" className="btn" disabled={bulkBusy} onClick={() => void bulkSetAvailability(true)}>
            {bulkBusy ? "Updating…" : "Mark in stock"}
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={bulkBusy}
            onClick={() => void bulkSetAvailability(false)}
          >
            Mark out of stock
          </button>
          <button type="button" className="btn-secondary" disabled={bulkBusy} onClick={() => setSelectedIds([])}>
            Clear
          </button>
        </div>
      ) : null}

      {!loading && products.length === 0 && !error ? (
        <EmptyState
          title={
            stockFilter === "in"
              ? "No in-stock products"
              : stockFilter === "out"
                ? "No out-of-stock products"
                : "No products yet"
          }
          hint={
            stockFilter !== "all"
              ? "Nothing matches this filter. Choose All to see the full catalog."
              : "Use Add product to create items, or sync from WooCommerce."
          }
          actions={
            stockFilter === "all" ? (
              <button type="button" className="btn" onClick={() => setShowAdd(true)}>
                Add product
              </button>
            ) : (
              <button type="button" className="btn-secondary" onClick={() => setStockFilter("all")}>
                Clear filter
              </button>
            )
          }
        />
      ) : (
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 36 }}>
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = somePageSelected && !allPageSelected;
                    }}
                    onChange={toggleSelectAll}
                    aria-label="Select all on page"
                    disabled={pageIds.length === 0}
                  />
                </th>
                <th>Product</th>
                <th>EAN / SKU</th>
                <th>Department / Category</th>
                <th>Qty</th>
                <th>Price</th>
                <th>Stock</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const id = productIdOf(p);
                const code = p.barcode ?? p.Barcode ?? p.sku ?? p.Sku ?? "—";
                const name = p.name ?? p.Name ?? code;
                const category = p.category ?? p.Category ?? "";
                const price = p.unitPrice ?? p.UnitPrice ?? 0;
                const stock = p.stockOnHand ?? p.StockOnHand ?? 0;
                const inStock = p.isInStock ?? p.IsInStock ?? stock > 0;
                const needsExpiry = p.needsOwnerExpiry ?? p.NeedsOwnerExpiry ?? false;
                const imageUrl = p.imageUrl ?? p.ImageUrl;
                const uploading = uploadingId === id;
                const toggling = togglingId === id;
                const savingEdit = savingEditId === id;
                const checked = selectedIds.includes(id);
                const categoryValue = categoryDrafts[id] ?? category;
                const parsedCat = parseCategory(categoryValue, categoryGroups);
                const rowSubOptions =
                  categoryGroups.find((g) => g.name === parsedCat.parent)?.subcategories ??
                  (parsedCat.sub ? [parsedCat.sub] : ["General"]);
                const qtyValue = qtyDrafts[id] ?? String(stock);
                const dirty =
                  categoryValue.trim() !== category ||
                  (qtyDrafts[id] != null && qtyDrafts[id] !== String(stock));

                return (
                  <tr key={id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelectOne(id)}
                        aria-label={`Select ${name}`}
                      />
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                        <img
                          src={imageUrl || PLACEHOLDER}
                          alt=""
                          width={36}
                          height={36}
                          style={{ borderRadius: 6, objectFit: "cover", background: "var(--theme-60)" }}
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = PLACEHOLDER;
                          }}
                        />
                        <div>
                          <strong style={{ fontSize: 13 }}>{name}</strong>
                          {needsExpiry ? (
                            <div>
                              <Link className="muted" href="/inventory#pending-expiry" style={{ fontSize: 12 }}>
                                Set expiry →
                              </Link>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td className="muted">{code}</td>
                    <td>
                      <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 140 }}>
                        <select
                          className="input"
                          style={{ padding: "6px 8px", fontSize: 12 }}
                          value={
                            categoryGroups.some((g) => g.name === parsedCat.parent)
                              ? parsedCat.parent
                              : "General"
                          }
                          onChange={(e) => {
                            const parent = e.target.value;
                            const subs =
                              categoryGroups.find((g) => g.name === parent)?.subcategories ?? [
                                "General",
                              ];
                            setCategoryDrafts((prev) => ({
                              ...prev,
                              [id]: formatCategory(parent, subs[0] ?? "General"),
                            }));
                          }}
                          disabled={savingEdit}
                          aria-label={`Department for ${name}`}
                        >
                          {!categoryGroups.some((g) => g.name === parsedCat.parent) ? (
                            <option value={parsedCat.parent}>{parsedCat.parent}</option>
                          ) : null}
                          {categoryGroups.map((g) => (
                            <option key={g.name} value={g.name}>
                              {g.name}
                            </option>
                          ))}
                        </select>
                        <select
                          className="input"
                          style={{ padding: "6px 8px", fontSize: 12 }}
                          value={parsedCat.sub}
                          onChange={(e) =>
                            setCategoryDrafts((prev) => ({
                              ...prev,
                              [id]: formatCategory(parsedCat.parent, e.target.value),
                            }))
                          }
                          disabled={savingEdit}
                          aria-label={`Category for ${name}`}
                        >
                          {(rowSubOptions.includes(parsedCat.sub)
                            ? rowSubOptions
                            : [parsedCat.sub, ...rowSubOptions]
                          ).map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                    <td>
                      <input
                        className="input"
                        style={{ maxWidth: 72, padding: "6px 8px", fontSize: 12 }}
                        value={qtyValue}
                        onChange={(e) => setQtyDrafts((prev) => ({ ...prev, [id]: e.target.value }))}
                        inputMode="numeric"
                        disabled={savingEdit}
                        aria-label={`Quantity for ${name}`}
                      />
                    </td>
                    <td>{formatAud(price)}</td>
                    <td>
                      <span className={inStock ? "success" : "error"} style={{ fontWeight: 600 }}>
                        {inStock ? "In stock" : "Out"}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: "6px 10px", fontSize: 12 }}
                          disabled={savingEdit || !dirty}
                          onClick={() => void saveProductEdits(id)}
                        >
                          {savingEdit ? "…" : "Save"}
                        </button>
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: "6px 10px", fontSize: 12 }}
                          disabled={toggling || inStock}
                          onClick={() => void setAvailability(id, true)}
                        >
                          In
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ padding: "6px 10px", fontSize: 12 }}
                          disabled={toggling || !inStock}
                          onClick={() => void setAvailability(id, false)}
                        >
                          Out
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ padding: "6px 10px", fontSize: 12 }}
                          disabled={uploading || !storeId}
                          onClick={() => startImageUpload(id, name)}
                        >
                          {uploading ? "…" : "Photo"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 ? (
        <div className="toolbar" style={{ marginTop: 12, position: "static" }}>
          <button className="btn-secondary" type="button" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>
            Previous
          </button>
          <span className="muted" style={{ fontSize: 13 }}>
            Page {page} of {totalPages}
          </span>
          <button
            className="btn-secondary"
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((p) => p + 1)}
          >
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
