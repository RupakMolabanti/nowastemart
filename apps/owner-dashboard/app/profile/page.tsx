"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { HelpSupport } from "../../components/layout/HelpSupport";
import { PageHeader } from "../../components/layout/PageHeader";
import { apiFetch, clearTokens, getAccessToken } from "../../lib/api";
import {
  ACCENT_PRESETS,
  applyUiThemeToDocument,
  cacheUiTheme,
  DEFAULT_ACCENT,
  DEFAULT_UI_THEME,
  inferThemeMode,
  matchingAccentPresetId,
  normalizeHex,
  resolveTheme,
  THEME_MODES,
  type UiThemeColors,
  type UiThemeMode,
} from "../../lib/uiTheme";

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
  uiThemeBackground?: string | null;
  UiThemeBackground?: string | null;
  uiThemeSurface?: string | null;
  UiThemeSurface?: string | null;
  uiThemeAccent?: string | null;
  UiThemeAccent?: string | null;
  storeLogoUrl?: string | null;
  StoreLogoUrl?: string | null;
};

function pick<T>(obj: Record<string, unknown>, camel: string, pascal: string): T | undefined {
  return (obj[camel] ?? obj[pascal]) as T | undefined;
}

export default function ProfilePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [hasStore, setHasStore] = useState(false);
  const [storeId, setStoreId] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [storeName, setStoreName] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [city, setCity] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [storePhoneNumber, setStorePhoneNumber] = useState("");
  const [restockSaveToDatabaseEnabled, setRestockSaveToDatabaseEnabled] = useState(false);
  const [theme, setTheme] = useState<UiThemeColors>({ ...DEFAULT_UI_THEME });
  const [storeLogoUrl, setStoreLogoUrl] = useState<string | null>(null);
  const [logoUploading, setLogoUploading] = useState(false);
  const [imageBackfillStarting, setImageBackfillStarting] = useState(false);

  useEffect(() => {
    if (!getAccessToken()) {
      router.replace("/login");
      return;
    }

    void loadProfile();
  }, [router]);

  function updateTheme(next: UiThemeColors) {
    const normalized = resolveTheme(inferThemeMode(next), next.accent);
    setTheme(normalized);
    applyUiThemeToDocument(normalized);
  }

  function setMode(mode: UiThemeMode) {
    updateTheme(resolveTheme(mode, theme.accent));
  }

  function setAccent(accent: string) {
    updateTheme(resolveTheme(inferThemeMode(theme), accent));
  }

  async function loadProfile() {
    setLoading(true);
    setLoadError(false);
    setStatus("");
    try {
      const res = await apiFetch("/api/profile");
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        const detail = data?.title ?? data?.message;
        setStatus(
          detail
            ? `Could not load profile: ${detail}`
            : `Could not load profile (${res.status}).`
        );
        setLoadError(true);
        return;
      }

      const profile = (await res.json()) as Profile;
      const loadedStoreId = pick<string>(profile as Record<string, unknown>, "storeId", "StoreId");
      setStoreId(loadedStoreId ?? null);
      setHasStore(!!loadedStoreId);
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

      const loadedTheme = resolveTheme(
        inferThemeMode({
          background:
            normalizeHex(
              pick<string>(profile as Record<string, unknown>, "uiThemeBackground", "UiThemeBackground")
            ) ?? DEFAULT_UI_THEME.background,
          surface:
            normalizeHex(pick<string>(profile as Record<string, unknown>, "uiThemeSurface", "UiThemeSurface")) ??
            DEFAULT_UI_THEME.surface,
        }),
        normalizeHex(pick<string>(profile as Record<string, unknown>, "uiThemeAccent", "UiThemeAccent")) ??
          DEFAULT_ACCENT
      );
      setTheme(loadedTheme);
      applyUiThemeToDocument(loadedTheme);
      cacheUiTheme(loadedTheme);
      setStoreLogoUrl(
        pick<string>(profile as Record<string, unknown>, "storeLogoUrl", "StoreLogoUrl") ?? null
      );
    } finally {
      setLoading(false);
    }
  }

  async function uploadStoreLogo(file: File) {
    setLogoUploading(true);
    setStatus("");
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await apiFetch("/api/profile/store-logo", { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus(data?.title ?? data?.message ?? `Logo upload failed (${res.status}).`);
        return;
      }
      const url =
        pick<string>(data as Record<string, unknown>, "storeLogoUrl", "StoreLogoUrl") ?? null;
      setStoreLogoUrl(url);
      window.dispatchEvent(new Event("owner-store-logo-changed"));
      setStatus("Store logo updated.");
    } finally {
      setLogoUploading(false);
    }
  }

  async function clearStoreLogo() {
    setLogoUploading(true);
    setStatus("");
    try {
      const res = await apiFetch("/api/profile/store-logo", { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus(data?.title ?? data?.message ?? `Could not remove logo (${res.status}).`);
        return;
      }
      setStoreLogoUrl(null);
      window.dispatchEvent(new Event("owner-store-logo-changed"));
      setStatus("Store logo removed.");
    } finally {
      setLogoUploading(false);
    }
  }

  async function startImageBackfill() {
    if (!storeId) return;
    const ok = window.confirm(
      "This looks up photos for every product that has no image. " +
        "It can take a long time for a large catalog (products are checked one by one). " +
        "Only barcodes found in public databases will get a photo. " +
        "Click OK only if you are fine waiting."
    );
    if (!ok) return;

    setImageBackfillStarting(true);
    setStatus("");
    try {
      const res = await apiFetch(`/api/products/stores/${storeId}/backfill-images`, { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { message?: string; title?: string };
      if (res.status === 409) {
        setStatus(data.title ?? "Image backfill is already running for this store.");
        return;
      }
      if (!res.ok && res.status !== 202) {
        setStatus(data.title ?? data.message ?? `Could not start image backfill (${res.status}).`);
        return;
      }
      setStatus(
        data.message ??
          "Image backfill started. It runs in the background — large catalogs can take a long time."
      );
    } finally {
      setImageBackfillStarting(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatus("");
    try {
      const accent = normalizeHex(theme.accent);
      if (!accent) {
        setStatus("Accent must be a hex value like #2563EB.");
        return;
      }
      const savedTheme = resolveTheme(inferThemeMode(theme), accent);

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
          uiThemeBackground: savedTheme.background,
          uiThemeSurface: savedTheme.surface,
          uiThemeAccent: savedTheme.accent,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus(data?.message ?? data?.title ?? `Save failed (${res.status}).`);
        return;
      }

      if (email) localStorage.setItem("userEmail", email);
      setTheme(savedTheme);
      applyUiThemeToDocument(savedTheme);
      cacheUiTheme(savedTheme);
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

  const activeMode = inferThemeMode(theme);
  const activeAccent = matchingAccentPresetId(theme.accent);

  if (loading) {
    return (
      <section>
        <PageHeader title="Profile" subtitle="Loading your details…" />
      </section>
    );
  }

  if (loadError) {
    return (
      <section>
        <PageHeader
          title="Profile"
          subtitle="Personal details, store info, and appearance."
          actions={
            <button className="btn-secondary" type="button" onClick={logout}>
              Log out
            </button>
          }
        />
        <div className="panel">
          <p className="error" style={{ marginTop: 0 }}>
            {status || "Could not load profile."}
          </p>
          <button className="btn" type="button" onClick={() => void loadProfile()}>
            Try again
          </button>
        </div>
        <HelpSupport />
      </section>
    );
  }

  return (
    <section>
      <PageHeader
        title="Profile"
        subtitle="Personal details, store info, and appearance."
        actions={
          <button className="btn-secondary" type="button" onClick={logout}>
            Log out
          </button>
        }
      />

      <form onSubmit={onSubmit}>
        <div className="panel">
          <h3>Personal details</h3>
          <div style={{ display: "grid", gap: 10, maxWidth: 560 }}>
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
        </div>

        {hasStore ? (
          <>
            <div className="panel">
              <h3>Store details</h3>
              <div style={{ display: "grid", gap: 10, maxWidth: 560 }}>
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

              <div id="store-logo" className="store-logo-editor" style={{ marginTop: 14 }}>
                <h3>Store logo</h3>
                <p className="muted" style={{ marginTop: 0, marginBottom: 10, fontSize: 13 }}>
                  Shown at the top of the Manager sidebar.
                </p>
                <div className="store-logo-editor-row">
                  <div className="store-logo-preview">
                    {storeLogoUrl ? (
                      <img src={storeLogoUrl} alt="Store logo preview" />
                    ) : (
                      <span className="muted">No logo yet</span>
                    )}
                  </div>
                  <div className="store-logo-editor-actions">
                    <label className="btn-secondary store-logo-file-btn">
                      {logoUploading ? "Uploading…" : "Upload logo"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        hidden
                        disabled={logoUploading}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (file) void uploadStoreLogo(file);
                        }}
                      />
                    </label>
                    {storeLogoUrl ? (
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={logoUploading}
                        onClick={() => void clearStoreLogo()}
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>

            <div className="panel">
              <h3>Inventory</h3>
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
                    — off by default. When off, restock is export-only for Idealpos; stock returns via POS sync.
                  </span>
                </span>
              </label>

              <div style={{ marginTop: 14 }}>
                <strong>Fetch missing product photos</strong>
                <p className="muted" style={{ marginTop: 6, marginBottom: 10, fontSize: 13 }}>
                  Looks up images for catalog products without photos. Can take a while on large catalogs.
                </p>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={!storeId || imageBackfillStarting}
                  onClick={() => void startImageBackfill()}
                >
                  {imageBackfillStarting ? "Starting…" : "Start photo backfill"}
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="panel">
            <p className="muted" style={{ margin: 0 }}>
              No store linked yet.{" "}
              <Link href="/store/setup" className="auth-link">
                Set up your store
              </Link>
            </p>
          </div>
        )}

        <div className="panel">
          <h3>Appearance</h3>
          <p className="muted" style={{ marginTop: 0, marginBottom: 10, fontSize: 13 }}>
            Light or Dark sets background and panels. Accent is for buttons, links, and selection only —
            success / warning / error stay fixed.
          </p>

          <div className="theme-mode-row" role="radiogroup" aria-label="Theme mode">
            {THEME_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                role="radio"
                aria-checked={activeMode === mode.id}
                className={`theme-mode-chip${activeMode === mode.id ? " active" : ""}`}
                onClick={() => setMode(mode.id)}
              >
                <span className="theme-preset-swatches" aria-hidden>
                  <i style={{ background: mode.background }} />
                  <i style={{ background: mode.surface }} />
                </span>
                <span>{mode.label}</span>
              </button>
            ))}
          </div>

          <p className="muted" style={{ margin: "14px 0 8px", fontSize: 12, fontWeight: 600 }}>
            Accent
          </p>
          <div className="theme-preset-row" role="list">
            {ACCENT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                role="listitem"
                className={`theme-preset-chip${activeAccent === preset.id ? " active" : ""}`}
                onClick={() => setAccent(preset.accent)}
                title={preset.label}
              >
                <span className="theme-preset-swatches" aria-hidden>
                  <i style={{ background: preset.accent }} />
                </span>
                <span>{preset.label}</span>
              </button>
            ))}
          </div>

          <label className="theme-color-field">
            <span>Custom accent</span>
            <span className="theme-color-inputs">
              <input
                type="color"
                value={normalizeHex(theme.accent) ?? DEFAULT_ACCENT}
                onChange={(e) => setAccent(e.target.value.toUpperCase())}
                aria-label="Accent color"
              />
              <input
                className="input"
                value={theme.accent}
                onChange={(e) => {
                  const v = e.target.value.trim();
                  if (normalizeHex(v)) setAccent(normalizeHex(v)!);
                  else setTheme({ ...theme, accent: v });
                }}
                maxLength={7}
                spellCheck={false}
              />
            </span>
          </label>
        </div>

        <div className="toolbar" style={{ position: "static" }}>
          <button className="btn" type="submit" disabled={saving}>
            {saving ? "Saving…" : "Save profile"}
          </button>
          <Link className="btn-secondary" href="/forgot-password">
            Change password
          </Link>
        </div>

        {status ? (
          <p
            className={status.includes("failed") || status.includes("Could not") ? "error" : "success"}
            style={{ marginTop: 12 }}
          >
            {status}
          </p>
        ) : null}
      </form>

      <HelpSupport />
    </section>
  );
}

