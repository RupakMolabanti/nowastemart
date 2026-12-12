import React, { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, Text, View, StyleSheet } from "react-native";
import {
  Elements,
  ExpressCheckoutElement,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { colors, radii, spacing, typography, fonts } from "../theme";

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
  customerEmail,
  orderId,
  onPaid,
  onError,
}: {
  amountLabel: string;
  customerEmail?: string;
  orderId?: string;
  onPaid: () => void;
  onError: (message: string) => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);
  const [ready, setReady] = useState(false);
  const [walletVisible, setWalletVisible] = useState(false);
  const [phase, setPhase] = useState<"form" | "processing" | "received">("form");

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
      setPhase("received");
      onPaid();
      return true;
    }

    if (paymentIntent?.status === "processing") {
      setPhase("received");
      onPaid();
      return true;
    }

    onError("Payment was not completed. Please try again.");
    return false;
  }

  async function submitCard() {
    if (!stripe || !elements || submitting || phase !== "form") return;
    setSubmitting(true);
    setPhase("processing");
    onError("");
    try {
      const paid = await finishPayment();
      if (!paid) setPhase("form");
    } catch (err) {
      setPhase("form");
      onError(err instanceof Error ? err.message : "Payment failed.");
    } finally {
      setSubmitting(false);
    }
  }

  async function onExpressConfirm() {
    if (!stripe || !elements || submitting || phase !== "form") return;
    setSubmitting(true);
    setPhase("processing");
    onError("");
    try {
      const paid = await finishPayment();
      if (!paid) setPhase("form");
    } catch (err) {
      setPhase("form");
      onError(err instanceof Error ? err.message : "Payment failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={styles.form}>
      {phase !== "form" ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator color={colors.primary} />
          <Text style={{ ...typography.body, color: colors.text, flex: 1 }}>
            {phase === "received"
              ? "Payment received. Opening your confirmation…"
              : "Processing payment…"}
          </Text>
        </View>
      ) : null}
      <View style={phase === "form" ? undefined : styles.concealed}>
      <View style={walletVisible ? styles.expressHost : styles.expressHidden}>
        <ExpressCheckoutElement
          options={{
            paymentMethods: {
              applePay: "auto",
              googlePay: "auto",
              link: "never",
            },
            buttonHeight: 48,
            buttonTheme: {
              applePay: "black",
              googlePay: "black",
            },
            layout: { maxColumns: 1, maxRows: 1 },
          }}
          onReady={(event) => {
            const methods = event?.availablePaymentMethods;
            setWalletVisible(Boolean(methods?.applePay || methods?.googlePay));
          }}
          onConfirm={() => {
            void onExpressConfirm();
          }}
        />
      </View>

      <View style={styles.elementHost}>
        <PaymentElement
          onReady={() => setReady(true)}
          options={{
            layout: {
              type: "accordion",
              defaultCollapsed: false,
              radios: false,
              spacedAccordionItems: false,
            },
            paymentMethodOrder: ["card"],
            wallets: {
              applePay: "never",
              googlePay: "never",
              link: "never",
            } as { applePay: "never"; googlePay: "never" },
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
      <Text style={styles.secureHint}>Card details stay with Stripe.</Text>
      </View>
    </View>
  );
}

export function WebStripePayment({
  publishableKey,
  clientSecret,
  customerEmail,
  amountLabel,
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
            colorBackground: colors.bgInput,
            colorText: colors.text,
            colorTextSecondary: colors.muted,
            colorTextPlaceholder: colors.muted,
            colorDanger: colors.deal,
            borderRadius: `${radii.md}px`,
            fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
            spacingUnit: "4px",
          },
          rules: {
            ".Input": {
              backgroundColor: colors.bgInput,
              border: `1px solid ${colors.border}`,
              boxShadow: "none",
            },
            ".Input:focus": {
              border: `1px solid ${colors.primary}`,
              boxShadow: `0 0 0 1px ${colors.primary}`,
            },
            ".Label": {
              color: colors.muted,
              fontFamily: fonts.semibold,
            },
          },
        },
      }}
    >
      <PayForm
        amountLabel={amountLabel}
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
    marginBottom: spacing.sm,
  },
  expressHidden: {
    height: 0,
    overflow: "hidden",
  },
  concealed: {
    display: "none",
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
    backgroundColor: colors.primary,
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
    color: colors.onPrimary,
    fontFamily: fonts.bold,
  },
  secureHint: {
    ...typography.caption,
    color: colors.muted,
    textAlign: "center",
    marginTop: 4,
  },
});