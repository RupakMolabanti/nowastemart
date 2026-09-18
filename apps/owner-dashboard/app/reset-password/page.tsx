"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? "https://api.nowastemart.com";

export default function ResetPasswordPage() {
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const initialToken = query.get("token") ?? "";
    setToken(initialToken);
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    try {
      const res = await fetch(`${API}/api/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });

      const body = await res.json().catch(() => ({}));
      setMessage(body?.message ?? (res.ok ? "Password reset successful." : `Request failed (${res.status})`));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="auth-shell">
      <form className="panel auth-card" onSubmit={onSubmit}>
        <h1 className="page-title" style={{ marginBottom: 4 }}>
          Reset password
        </h1>
        <p className="page-sub" style={{ marginBottom: 20 }}>
          Set a new password using the link from your email.
        </p>
        <div style={{ display: "grid", gap: 10 }}>
          <input className="input" placeholder="Reset token" value={token} onChange={(e) => setToken(e.target.value)} />
          <input
            className="input"
            placeholder="New password (min 8 chars)"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <button className="btn" type="submit" disabled={loading || !token || newPassword.length < 8}>
            {loading ? "Resetting..." : "Reset password"}
          </button>
          {message ? <div className={message.includes("failed") ? "error" : "success"}>{message}</div> : null}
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
