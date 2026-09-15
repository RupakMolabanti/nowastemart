"use client";

import { Suspense } from "react";
import { PageHeader } from "../../components/layout/PageHeader";
import BillingPageContent from "./BillingPageContent";

export default function BillingPage() {
  return (
    <Suspense
      fallback={
        <section>
          <PageHeader title="Billing" subtitle="Loading…" />
        </section>
      }
    >
      <BillingPageContent />
    </Suspense>
  );
}
