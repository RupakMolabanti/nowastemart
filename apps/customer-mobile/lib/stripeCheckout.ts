export const PAYMENT_STATUS_LABELS: Record<number, string> = {
  0: "No payment needed",
  1: "Payment pending",
  2: "Paid",
  3: "Payment failed",
  4: "Refunded",
};

export type OrderCheckoutResponse = {
  checkoutUrl: string;
  orderId: string;
};

export async function createOrderCheckout(
  authedFetch: (path: string, init?: RequestInit) => Promise<Response>,
  orderId: string,
  successUrl?: string,
  cancelUrl?: string
): Promise<OrderCheckoutResponse> {
  const res = await authedFetch(`/api/customer/orders/${orderId}/checkout`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      successUrl: successUrl ?? null,
      cancelUrl: cancelUrl ?? null,
    }),
  });

  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(String(body.message ?? body.title ?? `Checkout failed (${res.status})`));
  }

  const checkoutUrl = String(body.checkoutUrl ?? body.CheckoutUrl ?? "");
  if (!checkoutUrl) throw new Error("Stripe checkout URL was missing.");

  return {
    checkoutUrl,
    orderId: String(body.orderId ?? body.OrderId ?? orderId),
  };
}

export async function refreshOrder(
  authedFetch: (path: string, init?: RequestInit) => Promise<Response>,
  orderId: string
) {
  const res = await authedFetch(`/api/customer/orders/${orderId}`, { method: "GET" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(String((body as Record<string, unknown>).message ?? `Could not refresh order (${res.status})`));
  }
  return body;
}
