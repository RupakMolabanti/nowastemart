"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PasswordField } from "../../../components/auth/PasswordField";
import { BrandLogo } from "../../../components/layout/BrandLogo";
import { setTokens } from "../../../lib/api";

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:5080";

type InvitePreview = {
  email?: string;
  Email?: string;
  role?: string;
  Role?: string;
};

export default function CompleteRegistrationPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [role, setRole] = useState("Owner");

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const initialToken = query.get("token") ?? "";
    setToken(initialToken);

    if (!initialToken) {
      setChecking(false);
      setError("Registration link is missing or invalid.");
      return;
    }

    void (async () => {
      try {
        const res = await fetch(
          `${API}/api/auth/register/invite?token=${encodeURIComponent(initialToken)}`
        );
        if (!res.ok) {
          setError("This registration link is invalid or has expired.");
          return;
        }

        const data = (await res.json()) as InvitePreview;
        setEmail(data.email ?? data.Email ?? "");
        setRole(data.role ?? data.Role ?? "Owner");
      } catch {
        setError("Could not verify registration link.");
      } finally {
        setChecking(false);
      }
    })();
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`${API}/api/auth/register/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          fullName,
          phoneNumber: phoneNumber || null,
          password,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data?.message ?? data?.title ?? `Registration failed (${res.status})`);
        return;
      }

      setTokens(data);
      router.push(role === "Customer" ? "/login" : "/store/setup");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Registration failed.";
      setError(
        msg === "Failed to fetch"
          ? `Cannot reach API at ${API}. Make sure the API is running.`
          : msg
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="auth-shell">
      <form className="card auth-card" onSubmit={onSubmit}>
        <div className="auth-brand">
          <BrandLogo className="auth-brand-logo" priority />
        </div>
        <span className="page-badge">Almost there</span>
        <h1 className="page-title" style={{ marginBottom: 8 }}>
          Finish registration
        </h1>
        <p className="page-sub" style={{ marginBottom: 24 }}>
          {role === "Customer"
            ? "Set your details to activate your NoWasteMart account."
            : "Set your details to activate your owner account."}
        </p>

        {checking ? (
          <p className="muted">Verifying your link…</p>
        ) : error && !email ? (
          <div style={{ display: "grid", gap: 12 }}>
            <div className="error">{error}</div>
            <Link className="btn-secondary" href="/register" style={{ textAlign: "center" }}>
              Request a new link
            </Link>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            <input className="input" value={email} readOnly aria-readonly />
            <input
              className="input"
              placeholder="Full name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
            <input
              className="input"
              placeholder="Phone number (optional)"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
            />
            <PasswordField
              value={password}
              onChange={setPassword}
              placeholder="Password"
              autoComplete="new-password"
              required
            />

            <button
              className="btn"
              type="submit"
              disabled={loading || !token || !fullName || !password}
            >
              {loading ? "Creating account…" : "Create account"}
            </button>

            {error ? <div className="error">{error}</div> : null}
          </div>
        )}
      </form>
    </section>
  );
}
