import { Platform } from "react-native";
import * as Linking from "expo-linking";
import { initPaymentSheet, isPlatformPaySupported, presentPaymentSheet } from "@stripe/stripe-react-native";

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

export type OrderPaymentSheetResponse = {
  orderId: string;
  paymentIntentClientSecret: string;
  paymentIntentId: string;
  publishableKey: string;
  amountDue: number;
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

export async function createOrderPaymentSheet(
  authedFetch: (path: string, init?: RequestInit) => Promise<Response>,
  orderId: string
): Promise<OrderPaymentSheetResponse> {
  const res = await authedFetch(`/api/customer/orders/${orderId}/payment-sheet`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });

  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(String(body.message ?? body.title ?? `Payment sheet failed (${res.status})`));
  }

  const clientSecret = String(
    body.paymentIntentClientSecret ?? body.PaymentIntentClientSecret ?? ""
  );
  if (!clientSecret) throw new Error("Stripe PaymentIntent client secret was missing.");

  return {
    orderId: String(body.orderId ?? body.OrderId ?? orderId),
    paymentIntentClientSecret: clientSecret,
    paymentIntentId: String(body.paymentIntentId ?? body.PaymentIntentId ?? ""),
    publishableKey: String(body.publishableKey ?? body.PublishableKey ?? ""),
    amountDue: Number(body.amountDue ?? body.AmountDue ?? 0),
  };
}

/** Native Payment Sheet (iOS/Android). Falls back to browser Checkout on web. */
export async function presentNativePayment(
  authedFetch: (path: string, init?: RequestInit) => Promise<Response>,
  orderId: string,
  opts?: { customerEmail?: string }
): Promise<"paid" | "cancelled"> {
  if (Platform.OS === "web") {
    throw new Error("NATIVE_PAYMENT_UNSUPPORTED_ON_WEB");
  }

  const sheet = await createOrderPaymentSheet(authedFetch, orderId);
  const returnURL = Linking.createURL("stripe-redirect");
  const applePayReady =
    Platform.OS === "ios" && (await isPlatformPaySupported().catch(() => false));

  const baseSheet = {
    merchantDisplayName: "Inficart",
    paymentIntentClientSecret: sheet.paymentIntentClientSecret,
    returnURL,
    allowsDelayedPaymentMethods: false,
    defaultBillingDetails: opts?.customerEmail
      ? { email: opts.customerEmail }
      : undefined,
    appearance: {
      colors: {
        primary: "#0B3A5B",
      },
    },
  };

  // Apple Pay is only attached when the phone can actually use it. A missing Wallet
  // setup was closing the app as soon as the payment sheet opened.
  let { error: initError } = await initPaymentSheet({
    ...baseSheet,
    ...(applePayReady ? { applePay: { merchantCountryCode: "AU" as const } } : {}),
  });
  if (initError && applePayReady) {
    ({ error: initError } = await initPaymentSheet(baseSheet));
  }

  if (initError) {
    throw new Error(initError.message || "Could not prepare card payment.");
  }

  // Let the pay screen finish appearing before the native sheet is shown.
  await new Promise((resolve) => setTimeout(resolve, 350));

  const { error: presentError } = await presentPaymentSheet();
  if (presentError) {
    if (presentError.code === "Canceled") return "cancelled";
    throw new Error(presentError.message || "Payment failed.");
  }

  return "paid";
}

/** Ask the API to read the Stripe PaymentIntent and mark the order paid when it succeeded. */
export async function confirmOrderPayment(
  authedFetch: (path: string, init?: RequestInit) => Promise<Response>,
  orderId: string
) {
  const res = await authedFetch(`/api/customer/orders/${orderId}/confirm-payment`, {
    method: "POST",
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const record = body as Record<string, unknown>;
    throw new Error(String(record.message ?? record.title ?? `Could not confirm payment (${res.status})`));
  }
  return body;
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
