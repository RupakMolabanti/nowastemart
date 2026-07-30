"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { apiFetch, getAccessToken } from "../../../lib/api";

function slugify(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

export default function StoreSetupPage() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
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
        const stores = (await res.json()) as unknown[];
        if (stores.length > 0) router.replace("/billing");
      })
      .finally(() => setChecking(false));
  }, [router]);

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
        <h1 className="page-title">Set up your store</h1>
        <p className="page-sub">Loading…</p>
      </section>
    );
  }

  if (!token) {
    return (
      <section>
        <h1 className="page-title">Set up your store</h1>
        <p className="page-sub">Register or log in first, then add your store (one per owner account).</p>
        <div style={{ display: "flex", gap: 10 }}>
          <Link className="btn" href="/register">Register</Link>
          <Link className="btn" href="/login">Login</Link>
        </div>
      </section>
    );
  }

  return (
    <section>
      <h1 className="page-title">Set up your store</h1>
      <p className="page-sub">
        Add your supermarket location. Each owner account can create <strong>one</strong> store. Next you will connect WooCommerce.
      </p>

      <form className="card" onSubmit={onSubmit} style={{ maxWidth: 560 }}>
        <div style={{ display: "grid", gap: 12 }}>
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
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            Store code is a unique short id (lowercase, hyphens). Used for WooCommerce routing and POS.
          </p>
          <input className="input" placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} />
          <input className="input" placeholder="Street address" value={addressLine1} onChange={(e) => setAddressLine1(e.target.value)} />
          <input className="input" placeholder="Phone (optional)" value={phoneNumber} onChange={(e) => setPhoneNumber(e.target.value)} />

          <button className="btn" type="submit" disabled={loading || !name || !storeCode}>
            {loading ? "Creating…" : "Create store"}
          </button>

          {error ? <div className="error">{error}</div> : null}
        </div>
      </form>
    </section>
  );
}
