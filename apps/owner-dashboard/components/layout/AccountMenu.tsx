"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  AUTH_CHANGED_EVENT,
  apiFetch,
  clearTokens,
  getAccessToken,
  getRefreshToken,
} from "../../lib/api";

const AUTH_LINKS = [
  { href: "/login", label: "Login" },
  { href: "/register", label: "Register" },
];

type ProfilePreview = {
  fullName?: string;
  FullName?: string;
  email?: string;
  Email?: string;
};

function pick<T>(obj: Record<string, unknown> | null | undefined, camel: string, pascal: string): T | undefined {
  if (!obj) return undefined;
  return (obj[camel] ?? obj[pascal]) as T | undefined;
}

function initialsFromProfile(profile: ProfilePreview | null, fallbackEmail: string | null) {
  const name = pick<string>(profile as Record<string, unknown> | null, "fullName", "FullName");
  if (name?.trim()) return name.trim().charAt(0).toUpperCase();
  if (fallbackEmail) return fallbackEmail.charAt(0).toUpperCase();
  return "P";
}

export function AccountMenu() {
  const pathname = usePathname();
  const router = useRouter();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [profile, setProfile] = useState<ProfilePreview | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  const refreshAuth = useCallback(async () => {
    const token = getAccessToken();
    const hasToken = !!token;
    setSignedIn(hasToken);
    setUserEmail(typeof window !== "undefined" ? localStorage.getItem("userEmail") : null);

    if (!hasToken) {
      setProfile(null);
      return;
    }

    const res = await apiFetch("/api/profile");
    if (res.ok) {
      setProfile((await res.json()) as ProfilePreview);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
  }, [pathname, refreshAuth]);

  useEffect(() => {
    function onAuthChanged() {
      void refreshAuth();
    }

    window.addEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
  }, [refreshAuth]);

  async function logout() {
    const refreshToken = getRefreshToken();
    if (refreshToken) {
      await apiFetch("/api/auth/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      }).catch(() => undefined);
    }

    clearTokens();
    setSignedIn(false);
    setProfile(null);
    // ThemeProvider listens to AUTH_CHANGED_EVENT via clearTokens → reset defaults
    router.push("/login");
  }

  if (signedIn === null) {
    return <nav className="account-bar" aria-label="Account" />;
  }

  if (!signedIn) {
    return (
      <nav className="account-bar" aria-label="Account">
        {AUTH_LINKS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`account-link${pathname === item.href ? " active" : ""}`}
          >
            {item.label}
          </Link>
        ))}
        <Link
          href="/forgot-password"
          className={`account-link account-link-muted${pathname === "/forgot-password" ? " active" : ""}`}
        >
          Forgot password
        </Link>
      </nav>
    );
  }

  const displayName = pick<string>(profile as Record<string, unknown> | null, "fullName", "FullName") ?? "Profile";
  const avatar = initialsFromProfile(profile, userEmail);

  return (
    <nav className="account-bar" aria-label="Account">
      <Link href="/profile" className={`account-trigger${pathname === "/profile" ? " active" : ""}`}>
        <span className="account-avatar" aria-hidden>
          {avatar}
        </span>
        <span>{displayName}</span>
      </Link>
      <button type="button" className="account-link account-link-muted" onClick={logout}>
        Log out
      </button>
    </nav>
  );
}
