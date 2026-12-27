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
  const [token, setToken] = useState<string | null>(() => getAccessToken());

  useEffect(() => {
    setToken(getAccessToken());
  }, []);

  if (!token) {
    return (
      <section>
        <PageHeader title="Imperfect Sale" subtitle="Sign in to build clearance posters." />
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
          title="Imperfect Sale"
          subtitle="Build posters with a discount % or selling price. App catalog deals are published from the Deals tab."
        />
        <PromoPosterBuilder token={token} variant="clearance" />
      </section>
    </RequireFullManager>
  );
}
