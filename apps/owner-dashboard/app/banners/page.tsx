"use client";

import { FormEvent, Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "../../components/layout/PageHeader";
import { apiFetch, getAccessToken } from "../../lib/api";

type AnyStore = { storeId?: string; StoreId?: string; name?: string; Name?: string };

type ProductOption = {
  productId?: string;
  ProductId?: string;
  id?: string;
  Id?: string;
  name?: string;
  Name?: string;
};

type LinkedProduct = {
  productId?: string;
  ProductId?: string;
  productName?: string;
  ProductName?: string;
};

type BannerRow = {
  bannerId?: string;
  BannerId?: string;
  imageUrl?: string;
  ImageUrl?: string;
  title?: string;
  Title?: string;
  productIds?: string[];
  ProductIds?: string[];
  linkedProducts?: LinkedProduct[];
  LinkedProducts?: LinkedProduct[];
  sortOrder?: number;
  SortOrder?: number;
  isActive?: boolean;
  IsActive?: boolean;
};

function pick<T>(obj: Record<string, unknown>, camel: string, pascal: string): T | undefined {
  return (obj[camel] ?? obj[pascal]) as T | undefined;
}

function productIdOf(p: ProductOption): string {
  return p.productId ?? p.ProductId ?? p.id ?? p.Id ?? "";
}

function productNameOf(p: ProductOption): string {
  return p.name ?? p.Name ?? "Product";
}

function bannerProductIds(banner: BannerRow): string[] {
  const linked =
    pick<LinkedProduct[]>(banner as Record<string, unknown>, "linkedProducts", "LinkedProducts") ?? [];
  if (linked.length > 0) {
    return linked
      .map((p) => pick<string>(p as Record<string, unknown>, "productId", "ProductId") ?? "")
      .filter(Boolean);
  }
  return pick<string[]>(banner as Record<string, unknown>, "productIds", "ProductIds") ?? [];
}

function bannerProductLabels(banner: BannerRow): string[] {
  const linked =
    pick<LinkedProduct[]>(banner as Record<string, unknown>, "linkedProducts", "LinkedProducts") ?? [];
  if (linked.length > 0) {
    return linked.map(
      (p) => pick<string>(p as Record<string, unknown>, "productName", "ProductName") ?? "Product"
    );
  }
  return [];
}

export default function BannersPage() {
  return (
    <Suspense
      fallback={
        <section>
          <PageHeader title="App banners" subtitle="Loading…" />
        </section>
      }
    >
      <BannersPageContent />
    </Suspense>
  );
}

function BannersPageContent() {
  const searchParams = useSearchParams();
  const [token, setToken] = useState<string | null>(() => getAccessToken());
  const [stores, setStores] = useState<AnyStore[]>([]);
  const [storeId, setStoreId] = useState("");
  const [banners, setBanners] = useState<BannerRow[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [sortOrder, setSortOrder] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [editSelectedIds, setEditSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    setToken(getAccessToken());
  }, []);

  useEffect(() => {
    if (searchParams.get("promoted") === "1") {
      setStatus("Poster promoted — new banner is listed below.");
    }
  }, [searchParams]);

  useEffect(() => {
    if (!token) return;
    void apiFetch("/api/stores").then(async (res) => {
      if (!res.ok) return;
      const json = (await res.json()) as AnyStore[];
      setStores(json);
      const firstId = json?.[0]?.storeId ?? json?.[0]?.StoreId;
      if (firstId) setStoreId(firstId);
    });
  }, [token]);

  useEffect(() => {
    if (!token || !storeId) return;
    void loadBanners();
    void loadProducts();
    setSelectedProductIds([]);
    setEditingBannerId(null);
  }, [token, storeId]);

  async function loadBanners() {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/stores/${storeId}/banners`);
      if (!res.ok) {
        setStatus(`Could not load banners (${res.status})`);
        return;
      }
      setBanners((await res.json()) as BannerRow[]);
      setStatus((prev) => (prev.startsWith("Poster promoted") ? prev : ""));
    } finally {
      setLoading(false);
    }
  }

  async function loadProducts() {
    const params = new URLSearchParams({
      storeId,
      page: "1",
      pageSize: "200",
    });
    const res = await apiFetch(`/api/products?${params.toString()}`);
    if (!res.ok) {
      setProducts([]);
      return;
    }
    const body = (await res.json()) as { items?: ProductOption[]; Items?: ProductOption[] };
    setProducts(body.items ?? body.Items ?? []);
  }

  function toggleCreateProduct(id: string) {
    setSelectedProductIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function toggleEditProduct(id: string) {
    setEditSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!file) {
      setStatus("Choose a banner image (poster PNG/JPG works well).");
      return;
    }
    setLoading(true);
    setStatus("");
    try {
      const form = new FormData();
      form.append("image", file);
      if (title.trim()) form.append("title", title.trim());
      form.append("sortOrder", String(sortOrder));
      for (const id of selectedProductIds) {
        form.append("productIds", id);
      }
      const res = await apiFetch(`/api/stores/${storeId}/banners`, { method: "POST", body: form });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus((body as { message?: string })?.message ?? `Upload failed (${res.status})`);
        return;
      }
      setTitle("");
      setFile(null);
      setSelectedProductIds([]);
      setStatus("Banner added — it will show on the customer app home (free for now).");
      await loadBanners();
    } finally {
      setLoading(false);
    }
  }

  async function toggleActive(banner: BannerRow) {
    const id = pick<string>(banner as Record<string, unknown>, "bannerId", "BannerId");
    if (!id) return;
    const active = !(pick<boolean>(banner as Record<string, unknown>, "isActive", "IsActive") ?? true);
    setLoading(true);
    try {
      const res = await apiFetch(`/api/stores/${storeId}/banners/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: pick(banner as Record<string, unknown>, "title", "Title") ?? null,
          productIds: bannerProductIds(banner),
          sortOrder: pick(banner as Record<string, unknown>, "sortOrder", "SortOrder") ?? 0,
          isActive: active,
        }),
      });
      if (!res.ok) {
        setStatus(`Could not update banner (${res.status})`);
        return;
      }
      await loadBanners();
    } finally {
      setLoading(false);
    }
  }

  async function saveLinkedProducts(bannerId: string) {
    const banner = banners.find(
      (b) => pick<string>(b as Record<string, unknown>, "bannerId", "BannerId") === bannerId
    );
    if (!banner) return;
    setLoading(true);
    try {
      const res = await apiFetch(`/api/stores/${storeId}/banners/${bannerId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: pick(banner as Record<string, unknown>, "title", "Title") ?? null,
          productIds: editSelectedIds,
          sortOrder: pick(banner as Record<string, unknown>, "sortOrder", "SortOrder") ?? 0,
          isActive: pick(banner as Record<string, unknown>, "isActive", "IsActive") ?? true,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setStatus((body as { message?: string })?.message ?? `Could not save products (${res.status})`);
        return;
      }
      setEditingBannerId(null);
      setStatus("Linked products updated.");
      await loadBanners();
    } finally {
      setLoading(false);
    }
  }

  async function removeBanner(banner: BannerRow) {
    const id = pick<string>(banner as Record<string, unknown>, "bannerId", "BannerId");
    if (!id) return;
    if (!window.confirm("Remove this banner from the customer app?")) return;
    setLoading(true);
    try {
      const res = await apiFetch(`/api/stores/${storeId}/banners/${id}`, { method: "DELETE" });
      if (!res.ok) {
        setStatus(`Could not delete (${res.status})`);
        return;
      }
      await loadBanners();
    } finally {
      setLoading(false);
    }
  }

  const productChecklist = useMemo(
    () =>
      products.map((p) => ({
        id: productIdOf(p),
        name: productNameOf(p),
      })).filter((p) => p.id),
    [products]
  );

  if (!token) {
    return (
      <section>
        <PageHeader title="App banners" subtitle="Sign in to promote banners in the customer app." />
      </section>
    );
  }

  return (
    <section>
      <PageHeader
        title="App banners"
        subtitle="Promote posters or sale images on the customer home screen. Link one or more products so taps open those items."
      />

      <div className="toolbar">
        <select className="input" value={storeId} onChange={(e) => setStoreId(e.target.value)}>
          {stores.map((s) => {
            const id = s.storeId ?? s.StoreId ?? "";
            return (
              <option key={id} value={id}>
                {s.name ?? s.Name ?? "Store"}
              </option>
            );
          })}
        </select>
      </div>

      {status ? <p className="muted">{status}</p> : null}

      <form className="panel stack-md" onSubmit={(e) => void onCreate(e)} style={{ maxWidth: 640, marginBottom: 12 }}>
        <h3>Add banner</h3>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>
          Upload a wide image. Optionally select products to promote — customers who tap the banner open those products (or the store page if none are selected).
        </p>
        <label>
          Title (optional)
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Weekend special" />
        </label>
        <label>
          Sort order
          <input
            className="input"
            type="number"
            value={sortOrder}
            onChange={(e) => setSortOrder(Number(e.target.value))}
          />
        </label>
        <label>
          Image
          <input
            className="input"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
        <div>
          <div style={{ fontWeight: 600, marginBottom: 8 }}>Products to promote (optional)</div>
          {productChecklist.length === 0 ? (
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>No products in this store yet.</p>
          ) : (
            <div
              style={{
                maxHeight: 220,
                overflow: "auto",
                border: "1px solid var(--border, #ddd)",
                borderRadius: 8,
                padding: 10,
                display: "grid",
                gap: 6,
              }}
            >
              {productChecklist.map((p) => (
                <label key={p.id} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14 }}>
                  <input
                    type="checkbox"
                    checked={selectedProductIds.includes(p.id)}
                    onChange={() => toggleCreateProduct(p.id)}
                  />
                  {p.name}
                </label>
              ))}
            </div>
          )}
          {selectedProductIds.length > 0 ? (
            <p className="muted" style={{ marginTop: 8, fontSize: 13 }}>
              {selectedProductIds.length} product{selectedProductIds.length === 1 ? "" : "s"} selected
            </p>
          ) : null}
        </div>
        <button className="btn" type="submit" disabled={loading || !storeId}>
          {loading ? "Saving…" : "Promote banner"}
        </button>
      </form>

      <div style={{ display: "grid", gap: 16 }}>
        {banners.length === 0 && !loading ? <p className="muted">No banners yet.</p> : null}
        {banners.map((banner) => {
          const id = pick<string>(banner as Record<string, unknown>, "bannerId", "BannerId") ?? "";
          const url = pick<string>(banner as Record<string, unknown>, "imageUrl", "ImageUrl") ?? "";
          const active = pick<boolean>(banner as Record<string, unknown>, "isActive", "IsActive") ?? false;
          const labels = bannerProductLabels(banner);
          const ids = bannerProductIds(banner);
          const isEditing = editingBannerId === id;
          return (
            <article key={id} className="card" style={{ padding: 16, display: "grid", gap: 10, maxWidth: 640 }}>
              <img
                src={url}
                alt={pick<string>(banner as Record<string, unknown>, "title", "Title") ?? "Banner"}
                style={{
                  width: "100%",
                  maxWidth: 280,
                  marginInline: "auto",
                  borderRadius: 12,
                  aspectRatio: "2 / 3",
                  objectFit: "contain",
                  background: "#0F172A",
                }}
              />
              <div>
                <strong>{pick<string>(banner as Record<string, unknown>, "title", "Title") || "Untitled banner"}</strong>
                <span className="muted">
                  {" "}
                  · {active ? "Live" : "Hidden"} · order{" "}
                  {pick<number>(banner as Record<string, unknown>, "sortOrder", "SortOrder") ?? 0}
                </span>
              </div>
              <p className="muted" style={{ margin: 0, fontSize: 14 }}>
                {labels.length > 0
                  ? `Linked: ${labels.join(", ")}`
                  : ids.length > 0
                    ? `${ids.length} linked product${ids.length === 1 ? "" : "s"}`
                    : "No products linked — tap opens full store catalog"}
              </p>
              {isEditing ? (
                <div
                  style={{
                    maxHeight: 200,
                    overflow: "auto",
                    border: "1px solid var(--border, #ddd)",
                    borderRadius: 8,
                    padding: 10,
                    display: "grid",
                    gap: 6,
                  }}
                >
                  {productChecklist.map((p) => (
                    <label key={p.id} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14 }}>
                      <input
                        type="checkbox"
                        checked={editSelectedIds.includes(p.id)}
                        onChange={() => toggleEditProduct(p.id)}
                      />
                      {p.name}
                    </label>
                  ))}
                </div>
              ) : null}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {isEditing ? (
                  <>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => void saveLinkedProducts(id)}
                      disabled={loading}
                    >
                      Save products
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setEditingBannerId(null)}
                      disabled={loading}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setEditingBannerId(id);
                      setEditSelectedIds(ids);
                    }}
                    disabled={loading}
                  >
                    Edit products
                  </button>
                )}
                <button type="button" className="btn-secondary" onClick={() => void toggleActive(banner)} disabled={loading}>
                  {active ? "Hide" : "Show"}
                </button>
                <button type="button" className="btn-secondary" onClick={() => void removeBanner(banner)} disabled={loading}>
                  Remove
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
