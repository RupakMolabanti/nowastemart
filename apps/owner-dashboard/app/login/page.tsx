"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PasswordField } from "../../components/auth/PasswordField";
import { setTokens } from "../../lib/api";
import { OWNER_APP_TAGLINE, SUPPORT_EMAIL } from "../../lib/brand";

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? "https://api.nowastemart.com";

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
      // Enter the app immediately — don't keep "Signing in..." blocked on a second API call.
      router.push("/");
      void (async () => {
        try {
          const storesRes = await fetch(`${API}/api/stores`, {
            headers: { Authorization: `Bearer ${data.accessToken ?? data.AccessToken}` },
          });
          if (!storesRes.ok) return;
          const stores = (await storesRes.json()) as unknown[];
          if (stores.length === 0) router.replace("/store/setup");
        } catch {
          /* overview can recover if stores load later */
        }
      })();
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
      <form className="panel auth-card" onSubmit={onSubmit}>
        <h1 className="page-title" style={{ marginBottom: 4 }}>
          Sign in
        </h1>
        <p className="page-sub" style={{ marginBottom: 20 }}>
          {OWNER_APP_TAGLINE}
        </p>
        <div style={{ display: "grid", gap: 10 }}>
          <input className="input" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <PasswordField value={password} onChange={setPassword} placeholder="Password" required />

          <button className="btn" type="submit" disabled={loading || !email || !password}>
            {loading ? "Signing in..." : "Sign in"}
          </button>

          {error ? <div className="error">{error}</div> : null}

          <p className="muted" style={{ marginTop: 4, fontSize: 13 }}>
            Forgot password?{" "}
            <Link href="/forgot-password" className="auth-link">
              Reset here
            </Link>
          </p>

          <p className="muted" style={{ marginTop: 0, fontSize: 13 }}>
            No account?{" "}
            <Link href="/register" className="auth-link">
              Register
            </Link>
          </p>

          <p className="muted" style={{ marginTop: 8, fontSize: 12 }}>
            Need help?{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="auth-link">
              {SUPPORT_EMAIL}
            </a>
          </p>
        </div>
      </form>
    </section>
  );
}
