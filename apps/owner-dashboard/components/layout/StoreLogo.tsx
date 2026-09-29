"use client";

import Link from "next/link";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { AUTH_CHANGED_EVENT, apiFetch, getAccessToken } from "../../lib/api";
import { OWNER_APP_NAME, OWNER_LOGO_PATH, OWNER_WORDMARK_PATH } from "../../lib/brand";

type ProfileLogo = {
  storeName?: string | null;
  StoreName?: string | null;
  storeLogoUrl?: string | null;
  StoreLogoUrl?: string | null;
  storeId?: string | null;
  StoreId?: string | null;
};

function pick(obj: ProfileLogo | null, camel: string, pascal: string): string | null {
  if (!obj) return null;
  const v = (obj as Record<string, unknown>)[camel] ?? (obj as Record<string, unknown>)[pascal];
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

/**
 * Sidebar brand: owner's store logo when set, otherwise the Inficart app logo.
 */
export function StoreLogo() {
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [storeName, setStoreName] = useState<string | null>(null);
  const [hasStore, setHasStore] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  const refresh = useCallback(async () => {
    if (!getAccessToken()) {
      setSignedIn(false);
      setLogoUrl(null);
      setStoreName(null);
      setHasStore(false);
      return;
    }

    setSignedIn(true);
    const res = await apiFetch("/api/profile");
    if (!res.ok) return;
    const profile = (await res.json()) as ProfileLogo;
    setLogoUrl(pick(profile, "storeLogoUrl", "StoreLogoUrl"));
    setStoreName(pick(profile, "storeName", "StoreName"));
    setHasStore(!!pick(profile, "storeId", "StoreId"));
  }, []);

  useEffect(() => {
    void refresh();
    function onAuth() {
      void refresh();
    }
    window.addEventListener(AUTH_CHANGED_EVENT, onAuth);
    window.addEventListener("owner-store-logo-changed", onAuth);
    return () => {
      window.removeEventListener(AUTH_CHANGED_EVENT, onAuth);
      window.removeEventListener("owner-store-logo-changed", onAuth);
    };
  }, [refresh]);

  if (!signedIn) {
    return (
      <div className="store-logo-block">
        <Image
          src={OWNER_LOGO_PATH}
          alt={OWNER_APP_NAME}
          width={120}
          height={120}
          className="store-logo-img store-logo-img--app"
          priority
        />
        <Image
          src={OWNER_WORDMARK_PATH}
          alt="InfiCart"
          width={168}
          height={60}
          className="store-logo-wordmark"
          priority
        />
        <p className="store-logo-title">Manager</p>
        <p className="store-logo-hint muted">Sign in to continue</p>
      </div>
    );
  }

  if (logoUrl) {
    return (
      <Link href="/profile" className="store-logo-block store-logo-link" title="Change logo in Profile">
        <img src={logoUrl} alt={storeName ? `${storeName} logo` : "Store logo"} className="store-logo-img" />
        {storeName ? <span className="store-logo-name">{storeName}</span> : null}
      </Link>
    );
  }

  return (
    <Link href={hasStore ? "/profile#store-logo" : "/store/setup"} className="store-logo-block store-logo-upload">
      <Image
        src={OWNER_LOGO_PATH}
        alt={OWNER_APP_NAME}
        width={120}
        height={120}
        className="store-logo-img store-logo-img--app"
      />
      <Image
        src={OWNER_WORDMARK_PATH}
        alt="InfiCart"
        width={168}
        height={60}
        className="store-logo-wordmark"
      />
      <span className="store-logo-title">{storeName ?? (hasStore ? "Add your store logo" : "Set up your store")}</span>
      <span className="store-logo-hint muted">
        {hasStore ? "Shown here in your sidebar" : "Then add a logo on Profile"}
      </span>
    </Link>
  );
}