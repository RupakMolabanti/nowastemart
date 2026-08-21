"use client";

import { FormEvent, useEffect, useState } from "react";
import { PageHeader } from "../../components/layout/PageHeader";
import { apiFetch, getAccessToken } from "../../lib/api";

type AnyStore = { storeId?: string; StoreId?: string; name?: string; Name?: string };

type BannerRow = {
  bannerId?: string;
  BannerId?: string;
  imageUrl?: string;
  ImageUrl?: string;
  title?: string;
  Title?: string;
  productId?: string;
  ProductId?: string;
  sortOrder?: number;
  SortOrder?: number;
  isActive?: boolean;
  IsActive?: boolean;
};

function pick<T>(obj: Record<string, unknown>, camel: string, pascal: string): T | undefined {
  return (obj[camel] ?? obj[pascal]) as T | undefined;
}

export default function BannersPage() {
  const [token, setToken] = useState<string | null>(null);
  const [stores, setStores] = useState<AnyStore[]>([]);
  const [storeId, setStoreId] = useState("");
  const [banners, setBanners] = useState<BannerRow[]>([]);
  const [title, setTitle] = useState("");
  const [sortOrder, setSortOrder] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setToken(getAccessToken());
  }, []);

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
      setStatus("");
    } finally {
      setLoading(false);
    }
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
      const res = await apiFetch(`/api/stores/${storeId}/banners`, { method: "POST", body: form });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus((body as { message?: string })?.message ?? `Upload failed (${res.status})`);
        return;
      }
      setTitle("");
      setFile(null);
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
          productId: pick(banner as Record<string, unknown>, "productId", "ProductId") ?? null,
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
        subtitle="Promote posters or sale images on the customer home screen. Free for now — paid boosts come later."
      />

      <div className="toolbar" style={{ marginBottom: 16 }}>
        <label>
          Store{" "}
          <select value={storeId} onChange={(e) => setStoreId(e.target.value)}>
            {stores.map((s) => {
              const id = s.storeId ?? s.StoreId ?? "";
              return (
                <option key={id} value={id}>
                  {s.name ?? s.Name ?? "Store"}
                </option>
              );
            })}
          </select>
        </label>
      </div>

      {status ? <p className="muted">{status}</p> : null}

      <form className="card stack-md" onSubmit={(e) => void onCreate(e)} style={{ maxWidth: 560, marginBottom: 24, padding: 16 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>Add banner</h2>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>
          Upload a wide image (or a poster you generated under Promotions). Up to 5 banners per store while promotion is free.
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
          return (
            <article key={id} className="card" style={{ padding: 16, display: "grid", gap: 10, maxWidth: 640 }}>
              <img
                src={url}
                alt={pick<string>(banner as Record<string, unknown>, "title", "Title") ?? "Banner"}
                style={{ width: "100%", borderRadius: 12, aspectRatio: "16 / 7", objectFit: "cover" }}
              />
              <div>
                <strong>{pick<string>(banner as Record<string, unknown>, "title", "Title") || "Untitled banner"}</strong>
                <span className="muted"> · {active ? "Live" : "Hidden"} · order {pick<number>(banner as Record<string, unknown>, "sortOrder", "SortOrder") ?? 0}</span>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" className="btn secondary" onClick={() => void toggleActive(banner)} disabled={loading}>
                  {active ? "Hide" : "Show"}
                </button>
                <button type="button" className="btn secondary" onClick={() => void removeBanner(banner)} disabled={loading}>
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