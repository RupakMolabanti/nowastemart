"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { HelpSupport } from "../../components/layout/HelpSupport";
import { PageHeader } from "../../components/layout/PageHeader";
import { PasswordField } from "../../components/auth/PasswordField";
import { apiFetch, clearTokens, getAccessToken } from "../../lib/api";

type Profile = {
  userId?: string;
  UserId?: string;
  fullName?: string;
  FullName?: string;
  email?: string;
  Email?: string;
  phoneNumber?: string;
  PhoneNumber?: string;
  storeId?: string;
  StoreId?: string;
  storeName?: string;
  StoreName?: string;
  addressLine1?: string;
  AddressLine1?: string;
  city?: string;
  City?: string;
  postalCode?: string;
  PostalCode?: string;
  storePhoneNumber?: string;
  StorePhoneNumber?: string;
  restockSaveToDatabaseEnabled?: boolean;
  RestockSaveToDatabaseEnabled?: boolean;
};

function pick<T>(obj: Record<string, unknown>, camel: string, pascal: string): T | undefined {
  return (obj[camel] ?? obj[pascal]) as T | undefined;
}

export default function ProfilePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [hasStore, setHasStore] = useState(false);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [storeName, setStoreName] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [city, setCity] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [storePhoneNumber, setStorePhoneNumber] = useState("");
  const [restockSaveToDatabaseEnabled, setRestockSaveToDatabaseEnabled] = useState(false);

  useEffect(() => {
    if (!getAccessToken()) {
      router.replace("/login");
      return;
    }

    void loadProfile();
  }, [router]);

  async function loadProfile() {
    setLoading(true);
    setStatus("");
    try {
      const res = await apiFetch("/api/profile");
      if (!res.ok) {
        setStatus(`Could not load profile (${res.status}).`);
        return;
      }

      const profile = (await res.json()) as Profile;
      const storeId = pick<string>(profile as Record<string, unknown>, "storeId", "StoreId");
      setHasStore(!!storeId);
      setFullName(pick<string>(profile as Record<string, unknown>, "fullName", "FullName") ?? "");
      setEmail(pick<string>(profile as Record<string, unknown>, "email", "Email") ?? "");
      setPhoneNumber(pick<string>(profile as Record<string, unknown>, "phoneNumber", "PhoneNumber") ?? "");
      setStoreName(pick<string>(profile as Record<string, unknown>, "storeName", "StoreName") ?? "");
      setAddressLine1(pick<string>(profile as Record<string, unknown>, "addressLine1", "AddressLine1") ?? "");
      setCity(pick<string>(profile as Record<string, unknown>, "city", "City") ?? "");
      setPostalCode(pick<string>(profile as Record<string, unknown>, "postalCode", "PostalCode") ?? "");
      setStorePhoneNumber(
        pick<string>(profile as Record<string, unknown>, "storePhoneNumber", "StorePhoneNumber") ?? ""
      );
      setRestockSaveToDatabaseEnabled(
        Boolean(
          pick<boolean>(
            profile as Record<string, unknown>,
            "restockSaveToDatabaseEnabled",
            "RestockSaveToDatabaseEnabled"
          )
        )
      );
    } finally {
      setLoading(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatus("");
    try {
      const res = await apiFetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          email,
          phoneNumber: phoneNumber || null,
          storeName: hasStore ? storeName : null,
          addressLine1: addressLine1 || null,
          city: city || null,
          postalCode: postalCode || null,
          storePhoneNumber: storePhoneNumber || null,
          restockSaveToDatabaseEnabled,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus(data?.message ?? data?.title ?? `Save failed (${res.status}).`);
        return;
      }

      if (email) localStorage.setItem("userEmail", email);
      window.dispatchEvent(new Event("owner-auth-changed"));
      setStatus("Profile saved.");
    } finally {
      setSaving(false);
    }
  }

  function logout() {
    clearTokens();
    router.push("/login");
  }

  if (loading) {
    return (
      <section>
        <PageHeader badge="Account" title="My profile" subtitle="Loading your details…" />
      </section>
    );
  }

  return (
    <section>
      <PageHeader
        badge="Account"
        title="My profile"
        subtitle="Update your personal details and store information."
      />

      <form className="card" onSubmit={onSubmit} style={{ maxWidth: 640 }}>
        <h3 style={{ marginTop: 0 }}>Personal details</h3>
        <div style={{ display: "grid", gap: 12 }}>
          <input
            className="input"
            placeholder="Full name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
          <input
            className="input"
            placeholder="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            className="input"
            placeholder="Mobile number"
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
          />
        </div>

        {hasStore ? (
          <>
            <h3 style={{ marginTop: 28 }}>Store details</h3>
            <div style={{ display: "grid", gap: 12 }}>
              <input
                className="input"
                placeholder="Store name"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                required
              />
              <input
                className="input"
                placeholder="Street address"
                value={addressLine1}
                onChange={(e) => setAddressLine1(e.target.value)}
              />
              <input className="input" placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} />
              <input
                className="input"
                placeholder="Postal code"
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
              />
              <input
                className="input"
                placeholder="Store phone"
                value={storePhoneNumber}
                onChange={(e) => setStorePhoneNumber(e.target.value)}
              />
            </div>

            <h3 style={{ marginTop: 28 }}>Inventory</h3>
            <label className="profile-setting-toggle">
              <input
                type="checkbox"
                checked={restockSaveToDatabaseEnabled}
                onChange={(e) => setRestockSaveToDatabaseEnabled(e.target.checked)}
              />
              <span>
                <strong>Also save restock to catalog</strong>
                <span className="muted profile-setting-hint">
                  {" "}
                  — off by default. When off, restock is export-only for Idealpos and stock updates come back via POS
                  sync. When on, you can save restock directly in this app too.
                </span>
              </span>
            </label>
          </>
        ) : (
          <p className="muted" style={{ marginTop: 24 }}>
            No store linked yet.{" "}
            <Link href="/store/setup" style={{ color: "var(--gold-bright)" }}>
              Set up your store
            </Link>{" "}
            to edit store name and address here.
          </p>
        )}

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 24 }}>
          <button className="btn" type="submit" disabled={saving}>
            {saving ? "Saving…" : "Save profile"}
          </button>
          <Link className="btn-secondary" href="/forgot-password">
            Change password
          </Link>
          <button className="btn-secondary" type="button" onClick={logout}>
            Log out
          </button>
        </div>

        {status ? <p className={status.includes("failed") || status.includes("Could not") ? "error" : "success"} style={{ marginTop: 12 }}>{status}</p> : null}
      </form>

      <HelpSupport />
    </section>
  );
}
