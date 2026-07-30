"use client";

import { Suspense } from "react";
import BillingPageContent from "./BillingPageContent";

export default function BillingPage() {
  return (
    <Suspense fallback={<p className="muted">Loading billing…</p>}>
      <BillingPageContent />
    </Suspense>
  );
}
