import React, { createElement, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, Text, View, StyleSheet } from "react-native";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { colors, radii, spacing, typography } from "../theme";

type WebStripePaymentProps = {
  publishableKey: string;
  clientSecret: string;
  customerEmail?: string;
  amountLabel: string;
  onPaid: () => void;
  onError: (message: string) => void;
};

function PayForm({
  amountLabel,
  customerEmail,
  onPaid,
  onError,
}: {
  amountLabel: string;
  customerEmail?: string;
  onPaid: () => void;
  onError: (message: string) => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);
  const [ready, setReady] = useState(false);

  async function submit() {
    if (!stripe || !elements || submitting) return;
    setSubmitting(true);
    onError("");
    try {
      const returnUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}${window.location.pathname}${window.location.search}`
          : "https://www.nowastemart.com/app/";
      const { error, paymentIntent } = await stripe.confirmPayment({
        elements,
        confirmParams: {
          return_url: returnUrl,
          receipt_email: customerEmail || undefined,
        },
        redirect: "if_required",
      });

      if (error) {
        if (error.type === "validation_error") {
          onError(error.message || "Check your card details.");
        } else {
          onError(error.message || "Payment failed.");
        }
        return;
      }

      if (paymentIntent?.status === "succeeded" || paymentIntent?.status === "processing") {
        onPaid();
        return;
      }

      onError("Payment was not completed. Please try again.");
    } catch (err) {
      onError(err instanceof Error ? err.message : "Payment failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={styles.form}>
      {createElement(
        "div",
        { style: { marginBottom: 12 } },
        <PaymentElement
          onReady={() => setReady(true)}
          options={{
            layout: "tabs",
            defaultValues: customerEmail ? { billingDetails: { email: customerEmail } } : undefined,
          }}
        />
      )}
      {!ready ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator color={colors.primary} />
          <Text style={{ ...typography.body, color: colors.muted }}>Loading secure card form…</Text>
        </View>
      ) : null}
      <Pressable
        style={[styles.payBtn, (!stripe || !elements || submitting || !ready) && styles.payBtnDisabled]}
        disabled={!stripe || !elements || submitting || !ready}
        onPress={() => void submit()}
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
        customerEmail={customerEmail}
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
