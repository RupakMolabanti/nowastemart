"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PageHeader } from "../../components/layout/PageHeader";
import { getAccessToken } from "../../lib/api";
import { RequireFullManager } from "../../components/billing/RequireFullManager";

const PromoPosterBuilder = dynamic(
  () =>
    import("../../components/promotions/PromoPosterBuilder").then((m) => ({
      default: m.PromoPosterBuilder,
    })),
  {
    ssr: false,
    loading: () => <p className="muted">Loading poster builder…</p>,
  }
);

export default function ClearancePage() {
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    setToken(getAccessToken());
  }, []);

  if (!token) {
    return (
      <section>
        <PageHeader
          badge="Imperfect Sale"
          title="Imperfect Sale posters"
          subtitle="Please sign in as a store owner or admin."
        />
        <Link className="btn" href="/login">
          Go to Login
        </Link>
      </section>
    );
  }

  return (
    <RequireFullManager feature="Imperfect Sale">
    <section>
      <PageHeader
        badge="Imperfect goods"
        title="Imperfect Sale"
        subtitle="Build posters for marked-down or imperfect stock — packaging dents, short-dated, or clearance lines. Separate from your main Promotions templates."
      />
      <PromoPosterBuilder token={token} variant="clearance" />
    </section>
    </RequireFullManager>
  );
}
