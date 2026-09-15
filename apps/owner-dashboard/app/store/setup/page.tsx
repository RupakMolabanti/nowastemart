"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PageHeader } from "../../../components/layout/PageHeader";
import { apiFetch, getAccessToken } from "../../../lib/api";

function slugify(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

type StoreRow = {
  storeId?: string;
  StoreId?: string;
  name?: string;
  Name?: string;
  storeCode?: string;
  StoreCode?: string;
  city?: string;
  City?: string;
  addressLine1?: string;
  AddressLine1?: string;
  phoneNumber?: string;
  PhoneNumber?: string;
};

export default function StoreSetupPage() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [existing, setExisting] = useState<StoreRow | null>(null);
  const [name, setName] = useState("");
  const [storeCode, setStoreCode] = useState("");
  const [city, setCity] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [codeTouched, setCodeTouched] = useState(false);

  useEffect(() => {
    const t = getAccessToken();
    setToken(t);
    if (!t) {
      setChecking(false);
      return;
    }

    apiFetch("/api/stores")
      .then(async (res) => {
        if (!res.ok) return;
        const stores = (await res.json()) as StoreRow[];
        if (stores.length > 0) setExisting(stores[0] ?? null);
      })
      .finally(() => setChecking(false));
  }, []);

  useEffect(() => {
    if (!codeTouched && name) setStoreCode(slugify(name));
  }, [name, codeTouched]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await apiFetch("/api/stores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          storeCode: slugify(storeCode),
          city: city || null,
          addressLine1: addressLine1 || null,
          phoneNumber: phoneNumber || null,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data?.title ?? data?.message ?? `Could not create store (${res.status})`);
        return;
      }

      router.push(`/billing?storeId=${encodeURIComponent(data?.storeId ?? data?.StoreId ?? "")}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not create store.";
      setError(msg === "Failed to fetch" ? "Cannot reach API. Is the backend running?" : msg);
    } finally {
      setLoading(false);
    }
  }

  if (checking) {
    return (
      <section>
        <PageHeader title="My Store" subtitle="Loading…" />
      </section>
    );
  }

  if (!token) {
    return (
      <section>
        <PageHeader title="My Store" subtitle="Sign in first, then add your store." />
        <div className="toolbar">
          <Link className="btn" href="/register">
            Register
          </Link>
          <Link className="btn-secondary" href="/login">
            Login
          </Link>
        </div>
      </section>
    );
  }

  if (existing) {
    const storeName = existing.name ?? existing.Name ?? "Your store";
    const code = existing.storeCode ?? existing.StoreCode ?? "—";
    const cityLabel = existing.city ?? existing.City;
    const address = existing.addressLine1 ?? existing.AddressLine1;
    const phone = existing.phoneNumber ?? existing.PhoneNumber;
    const storeId = existing.storeId ?? existing.StoreId ?? "";

    return (
      <section>
        <PageHeader
          title="My Store"
          subtitle="Store details, billing, and catalog connections."
          actions={
            <Link className="btn-secondary" href="/profile">
              Edit in profile
            </Link>
          }
        />

        <div className="panel">
          <h3>{storeName}</h3>
          <dl className="ops-meta">
            <div>
              <dt>Store code</dt>
              <dd>{code}</dd>
            </div>
            {cityLabel ? (
              <div>
                <dt>City</dt>
                <dd>{cityLabel}</dd>
              </div>
            ) : null}
            {address ? (
              <div>
                <dt>Address</dt>
                <dd>{address}</dd>
              </div>
            ) : null}
            {phone ? (
              <div>
                <dt>Phone</dt>
                <dd>{phone}</dd>
              </div>
            ) : null}
          </dl>
        </div>

        <div className="toolbar" style={{ position: "static" }}>
          <Link className="btn-secondary" href="/profile">
            Profile &amp; logo
          </Link>
          <Link className="btn-secondary" href={`/billing?storeId=${encodeURIComponent(storeId)}`}>
            Billing
          </Link>
          <Link className="btn-secondary" href="/integrations">
            WooCommerce
          </Link>
          <Link className="btn-secondary" href="/orders">
            Orders &amp; delivery
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section>
      <PageHeader
        title="My Store"
        subtitle="Add your supermarket location. One store per owner account."
      />

      <form className="panel" onSubmit={onSubmit} style={{ maxWidth: 560 }}>
        <h3>Create store</h3>
        <div style={{ display: "grid", gap: 10 }}>
          <input
            className="input"
            placeholder="Store name (e.g. Superrmart Parramatta)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <input
            className="input"
            placeholder="Store code (e.g. parramatta)"
            value={storeCode}
            onChange={(e) => {
              setCodeTouched(true);
              setStoreCode(e.target.value);
            }}
            required
          />
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            Unique short id (lowercase, hyphens). Used for WooCommerce routing and POS.
          </p>
          <input className="input" placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} />
          <input
            className="input"
            placeholder="Street address"
            value={addressLine1}
            onChange={(e) => setAddressLine1(e.target.value)}
          />
          <input
            className="input"
            placeholder="Phone (optional)"
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
          />

          <button className="btn" type="submit" disabled={loading || !name || !storeCode}>
            {loading ? "Creating…" : "Create store"}
          </button>

          {error ? <div className="error">{error}</div> : null}
        </div>
      </form>
    </section>
  );
}
