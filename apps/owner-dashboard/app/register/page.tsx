"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BrandLogo } from "../../components/layout/BrandLogo";
import { SUPPORT_EMAIL, OWNER_APP_TAGLINE } from "../../lib/brand";

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:5080";

export default function RegisterPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`${API}/api/auth/register/request-invite`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, role: "Owner" }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data?.message ?? data?.title ?? `Request failed (${res.status})`);
        return;
      }

      setSent(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Request failed.";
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
        <span className="page-badge">Get started</span>
        <h1 className="page-title" style={{ marginBottom: 8 }}>
          Create owner account
        </h1>
        <p className="page-sub" style={{ marginBottom: 24 }}>
          {sent
            ? "Check your inbox for a registration link. It expires in 24 hours."
            : "Enter your email and we will send you a secure link to finish signing up."}
        </p>

        {sent ? (
          <div style={{ display: "grid", gap: 12 }}>
            <p className="success" style={{ margin: 0 }}>
              If <strong>{email}</strong> can be registered, a link was sent to that inbox.
            </p>
            <button className="btn-secondary" type="button" onClick={() => router.push("/login")}>
              Back to sign in
            </button>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            <input
              className="input"
              placeholder="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <button className="btn" type="submit" disabled={loading || !email}>
              {loading ? "Sending link…" : "Send registration link"}
            </button>

            {error ? <div className="error">{error}</div> : null}

            <p className="muted" style={{ marginTop: 6 }}>
              Already have an account?{" "}
              <Link href="/login" style={{ color: "var(--gold-bright)" }}>
                Sign in
              </Link>
            </p>

            <p className="muted" style={{ marginTop: 6, fontSize: 12 }}>
              Need help?{" "}
              <a href={`mailto:${SUPPORT_EMAIL}`} style={{ color: "var(--gold-bright)" }}>
                {SUPPORT_EMAIL}
              </a>
            </p>
          </div>
        )}
      </form>
    </section>
  );
}
