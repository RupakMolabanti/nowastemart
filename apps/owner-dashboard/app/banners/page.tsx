"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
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

  function toggleEditProduct(id: string) {
    setEditSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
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
        subtitle="App banners use the 1:1 poster generated in Promotions. Uploaded images cannot be published."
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

      <div className="panel stack-md" style={{ maxWidth: 640, marginBottom: 12 }}>
        <h3>Add banner</h3>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>
          Generate a 1:1 app poster in Promotions, then use Promote 1:1 poster to app banner. That poster shows the discount and leaves the price off.
        </p>
      </div>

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
                  aspectRatio: "1 / 1",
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
