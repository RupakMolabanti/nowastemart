"use client";

import { Suspense } from "react";
import { PageHeader } from "../../components/layout/PageHeader";
import PayoutsPageContent from "./PayoutsPageContent";

export default function PayoutsPage() {
  return (
    <Suspense
      fallback={
        <section>
          <PageHeader title="Payouts" subtitle="Loading…" />
        </section>
      }
    >
      <PayoutsPageContent />
    </Suspense>
  );
}