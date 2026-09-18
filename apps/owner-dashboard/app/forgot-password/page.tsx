"use client";

import Link from "next/link";
import { useState } from "react";

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? "https://api.nowastemart.com";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    try {
      const res = await fetch(`${API}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      const body = await res.json().catch(() => ({}));
      setMessage(body?.message ?? (res.ok ? "If the email exists, reset link sent." : `Request failed (${res.status})`));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="auth-shell">
      <form className="panel auth-card" onSubmit={onSubmit}>
        <h1 className="page-title" style={{ marginBottom: 4 }}>
          Forgot password
        </h1>
        <p className="page-sub" style={{ marginBottom: 20 }}>
          Enter your email and we will send a password reset link.
        </p>
        <div style={{ display: "grid", gap: 10 }}>
          <input className="input" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className="btn" type="submit" disabled={loading || !email}>
            {loading ? "Sending..." : "Send reset link"}
          </button>
          {message ? <div className="success">{message}</div> : null}
          <p className="muted" style={{ fontSize: 13 }}>
            <Link href="/login" className="auth-link">
              Back to sign in
            </Link>
          </p>
        </div>
      </form>
    </section>
  );
}
