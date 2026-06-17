"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BrandLogo } from "../../components/layout/BrandLogo";
import { PasswordField } from "../../components/auth/PasswordField";
import { setTokens } from "../../lib/api";
import { OWNER_APP_TAGLINE, SUPPORT_EMAIL } from "../../lib/brand";

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:5080";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`${API}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ Email: email, Password: password }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data?.message ?? `Login failed (${res.status})`);
        return;
      }

      setTokens(data);
      const storesRes = await fetch(`${API}/api/stores`, {
        headers: { Authorization: `Bearer ${data.accessToken ?? data.AccessToken}` },
      });
      if (storesRes.ok) {
        const stores = (await storesRes.json()) as unknown[];
        router.push(stores.length > 0 ? "/" : "/store/setup");
      } else {
        router.push("/store/setup");
      }
    } catch (err: any) {
      const msg = err?.message ?? "Login failed.";
      setError(
        msg === "Failed to fetch"
          ? `Cannot reach API at ${API}. Make sure the API is running (dotnet run --project src/API).`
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
        <span className="page-badge">Welcome back</span>
        <h1 className="page-title" style={{ marginBottom: 8 }}>
          Sign in
        </h1>
        <p className="page-sub" style={{ marginBottom: 24 }}>
          {OWNER_APP_TAGLINE}
        </p>
        <div style={{ display: "grid", gap: 12 }}>
          <input className="input" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <PasswordField value={password} onChange={setPassword} placeholder="Password" required />

          <button className="btn" type="submit" disabled={loading || !email || !password}>
            {loading ? "Signing in..." : "Sign in"}
          </button>

          {error ? <div className="error">{error}</div> : null}

          <p className="muted" style={{ marginTop: 6 }}>
            Forgot password?{" "}
            <Link href="/forgot-password" style={{ color: "var(--gold-bright)" }}>
              Reset here
            </Link>
          </p>

          <p className="muted" style={{ marginTop: 6 }}>
            No account?{" "}
            <Link href="/register" style={{ color: "var(--gold-bright)" }}>
              Register
            </Link>
          </p>

          <p className="muted" style={{ marginTop: 14, fontSize: 12 }}>
            Need help?{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`} style={{ color: "var(--gold-bright)" }}>
              {SUPPORT_EMAIL}
            </a>
          </p>
        </div>
      </form>
    </section>
  );
}
