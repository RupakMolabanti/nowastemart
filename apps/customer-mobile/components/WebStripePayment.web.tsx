import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, Text, View, StyleSheet } from "react-native";
import {
  Elements,
  ExpressCheckoutElement,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { colors, radii, spacing, typography } from "../theme";

type WebStripePaymentProps = {
  publishableKey: string;
  clientSecret: string;
  customerEmail?: string;
  amountLabel: string;
  amountCents: number;
  orderId?: string;
  onPaid: () => void;
  onError: (message: string) => void;
};

function paymentReturnUrl(orderId?: string): string {
  if (typeof window === "undefined") return "https://www.nowastemart.com/app/";
  const url = new URL(`${window.location.origin}${window.location.pathname}${window.location.search}`);
  if (orderId) url.searchParams.set("paidOrderId", orderId);
  return url.toString();
}

function PayForm({
  amountLabel,
  amountCents,
  customerEmail,
  orderId,
  onPaid,
  onError,
}: {
  amountLabel: string;
  amountCents: number;
  customerEmail?: string;
  orderId?: string;
  onPaid: () => void;
  onError: (message: string) => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);
  const [ready, setReady] = useState(false);
  const [expressVisible, setExpressVisible] = useState(false);
  const [applePayHint, setApplePayHint] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!stripe || amountCents < 50) return;
      try {
        const pr = stripe.paymentRequest({
          country: "AU",
          currency: "aud",
          total: { label: "Inficart", amount: amountCents },
          requestPayerEmail: true,
        });
        const result = await pr.canMakePayment();
        if (cancelled) return;
        if (result?.applePay) {
          setApplePayHint(null);
        } else {
          const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
          const isSafari = /Safari/i.test(ua) && !/Chrome|CriOS|Android/i.test(ua);
          const isApple = /iPhone|iPad|Macintosh/i.test(ua);
          if (!isApple || !isSafari) {
            setApplePayHint(
              "Apple Pay only appears in Safari on iPhone/iPad/Mac with a card in Wallet. Chrome/Windows will not show it."
            );
          } else {
            setApplePayHint(
              "Safari does not offer Apple Pay here yet. In Stripe Dashboard, confirm Payment method domains shows www.nowastemart.com with Apple Pay = active in the same mode (Test/Live) as this site, and that Wallet has a card."
            );
          }
        }
      } catch {
        if (!cancelled) {
          setApplePayHint("Could not check Apple Pay availability on this device.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [stripe, amountCents]);

  async function finishPayment() {
    if (!stripe || !elements) return false;
    const { error, paymentIntent } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: paymentReturnUrl(orderId),
        receipt_email: customerEmail || undefined,
      },
      redirect: "if_required",
    });

    if (error) {
      onError(error.message || "Payment failed.");
      return false;
    }

    if (paymentIntent?.status === "succeeded") {
      onPaid();
      return true;
    }

    if (paymentIntent?.status === "processing") {
      onError("Payment is still processing. This screen will update once Stripe confirms it.");
      return false;
    }

    onError("Payment was not completed. Please try again.");
    return false;
  }

  async function submitCard() {
    if (!stripe || !elements || submitting) return;
    setSubmitting(true);
    onError("");
    try {
      await finishPayment();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Payment failed.");
    } finally {
      setSubmitting(false);
    }
  }

  async function onExpressConfirm() {
    if (!stripe || !elements || submitting) return;
    setSubmitting(true);
    onError("");
    try {
      await finishPayment();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Payment failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={styles.form}>
      <View style={styles.expressHost}>
        <ExpressCheckoutElement
          options={{
            paymentMethods: {
              applePay: "always",
              googlePay: "auto",
              link: "auto",
            },
            buttonHeight: 48,
          }}
          onReady={(event) => {
            const methods = event?.availablePaymentMethods as
              | { applePay?: boolean; googlePay?: boolean; link?: boolean }
              | undefined;
            const hasAny = Boolean(
              methods && (methods.applePay || methods.googlePay || methods.link)
            );
            setExpressVisible(hasAny);
          }}
          onConfirm={() => {
            void onExpressConfirm();
          }}
        />
      </View>

      {expressVisible ? (
        <Text style={styles.orLine}>Or pay with card</Text>
      ) : null}

      {applePayHint && !expressVisible ? (
        <Text style={styles.hint}>{applePayHint}</Text>
      ) : null}

      <View style={styles.elementHost}>
        <PaymentElement
          onReady={() => setReady(true)}
          options={{
            layout: "tabs",
            wallets: {
              applePay: "auto",
              googlePay: "auto",
            },
            defaultValues: customerEmail
              ? { billingDetails: { email: customerEmail } }
              : undefined,
          }}
        />
      </View>

      {!ready ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator color={colors.primary} />
          <Text style={{ ...typography.body, color: colors.muted }}>Loading secure card form…</Text>
        </View>
      ) : null}

      <Pressable
        style={[styles.payBtn, (!stripe || !elements || submitting || !ready) && styles.payBtnDisabled]}
        disabled={!stripe || !elements || submitting || !ready}
        onPress={() => void submitCard()}
      >
        <Text style={styles.payBtnText}>{submitting ? "Processing…" : `Pay ${amountLabel}`}</Text>
      </Pressable>
      <Text style={styles.secureHint}>Secured by Stripe — card details stay in this screen.</Text>
    </View>
  );
}

export function WebStripePayment({
  publishableKey,
  clientSecret,
  customerEmail,
  amountLabel,
  amountCents,
  orderId,
  onPaid,
  onError,
}: WebStripePaymentProps) {
  const stripePromise = useMemo(() => {
    if (!publishableKey) return null;
    return loadStripe(publishableKey) as Promise<Stripe | null>;
  }, [publishableKey]);

  if (!stripePromise || !clientSecret) {
    return (
      <Text style={{ ...typography.body, color: colors.muted }}>Preparing payment…</Text>
    );
  }

  return (
    <Elements
      stripe={stripePromise}
      options={{
        clientSecret,
        appearance: {
          theme: "stripe",
          variables: {
            colorPrimary: colors.primary,
            colorText: colors.text,
            colorDanger: colors.deal,
            borderRadius: `${radii.md}px`,
            fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
          },
        },
      }}
    >
      <PayForm
        amountLabel={amountLabel}
        amountCents={amountCents}
        customerEmail={customerEmail}
        orderId={orderId}
        onPaid={onPaid}
        onError={onError}
      />
    </Elements>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: spacing.sm,
  },
  expressHost: {
    minHeight: 12,
    marginBottom: 4,
  },
  orLine: {
    ...typography.caption,
    color: colors.muted,
    textAlign: "center",
    marginVertical: 8,
  },
  hint: {
    ...typography.caption,
    color: colors.muted,
    marginBottom: 8,
    lineHeight: 18,
  },
  elementHost: {
    marginBottom: 12,
    minHeight: 180,
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 8,
  },
  payBtn: {
    backgroundColor: colors.chrome,
    borderRadius: radii.md,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  payBtnDisabled: {
    opacity: 0.55,
  },
  payBtnText: {
    ...typography.body,
    color: colors.onChrome,
    fontWeight: "700",
  },
  secureHint: {
    ...typography.caption,
    color: colors.muted,
    textAlign: "center",
    marginTop: 4,
  },
});