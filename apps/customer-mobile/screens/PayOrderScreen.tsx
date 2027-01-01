import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, Text, View } from "react-native";
import { WebStripePayment } from "../components/WebStripePayment";
import { Card, PrimaryButton, StatusBanner } from "../components/ui";
import { formatAud } from "../lib/currency";
import { createOrderPaymentSheet, presentNativePayment } from "../lib/stripeCheckout";
import { FULFILLMENT_LABELS, formatDeliveryAddress, type NormalizedOrder } from "../lib/normalize";
import { colors, spacing, typography } from "../theme";

type PayOrderScreenProps = {
  order: NormalizedOrder;
  customerEmail?: string;
  authedFetch: (path: string, init?: RequestInit) => Promise<Response>;
  onPaid: () => void;
  onCancel: () => void;
};

export function PayOrderScreen({
  order,
  customerEmail,
  authedFetch,
  onPaid,
  onCancel,
}: PayOrderScreenProps) {
  const [clientSecret, setClientSecret] = useState("");
  const [publishableKey, setPublishableKey] = useState("");
  const [amountDue, setAmountDue] = useState(
    order.serviceFeeOnline
      ? order.onlinePaymentAmount > 0
        ? order.onlinePaymentAmount
        : order.platformFeeAmount + order.itemMarkupAmount
      : order.amountDue > 0
        ? order.amountDue
        : order.totalAmount
  );
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const authedFetchRef = useRef(authedFetch);
  authedFetchRef.current = authedFetch;
  const onPaidRef = useRef(onPaid);
  onPaidRef.current = onPaid;
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;
  const customerEmailRef = useRef(customerEmail);
  customerEmailRef.current = customerEmail;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setConfirming(false);
      setError(null);
      setClientSecret("");
      try {
        if (Platform.OS !== "web") {
          const outcome = await presentNativePayment(authedFetchRef.current, order.orderId, {
            customerEmail: customerEmailRef.current,
          });
          if (cancelled) return;
          if (outcome === "paid") {
            setConfirming(true);
            setLoading(false);
            onPaidRef.current();
          } else {
            onCancelRef.current();
          }
          return;
        }
        const sheet = await createOrderPaymentSheet(authedFetchRef.current, order.orderId);
        if (cancelled) return;
        setClientSecret(sheet.paymentIntentClientSecret);
        setPublishableKey(sheet.publishableKey);
        if (sheet.amountDue > 0) setAmountDue(sheet.amountDue);
      } catch (err) {
        if (!cancelled) {
          const message = err instanceof Error ? err.message : "Could not start payment.";
          if (/already paid/i.test(message)) {
            setConfirming(true);
            onPaidRef.current();
            return;
          }
          setError(message);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [order.orderId, attempt]);

  const amountLabel = formatAud(amountDue);
  const amountCents = Math.max(0, Math.round(amountDue * 100));

  const fulfillment = FULFILLMENT_LABELS[order.fulfillmentType] ?? "Order";

  return (
    <Card>
      <Text style={{ ...typography.caption, color: colors.textSoft }}>{order.storeName}</Text>
      <Text style={{ ...typography.caption, color: colors.muted, marginTop: 2 }}>{fulfillment}</Text>
      {order.fulfillmentType !== 0 ? (
        <View style={{ marginTop: spacing.sm }}>
          <Text style={typography.label}>Delivering to</Text>
          <Text style={{ ...typography.body, color: colors.text, marginTop: 4 }}>
            {formatDeliveryAddress(order.deliveryAddress, { includePhone: true }) ||
              "Delivery address unavailable."}
          </Text>
        </View>
      ) : null}
      <Text style={{ ...typography.display, marginTop: spacing.sm }}>{amountLabel}</Text>
      {order.serviceFeeOnline ? (
        <Text style={{ ...typography.body, marginTop: spacing.xs }}>
          Service fee and item amount, paid by card now.
          {order.amountDue > 0 ? ` You pay ${formatAud(order.amountDue)} in cash on delivery.` : ""}
        </Text>
      ) : null}
      {order.walletAmountApplied > 0 ? (
        <Text style={{ ...typography.body, color: colors.success, marginTop: spacing.xs }}>
          {formatAud(order.walletAmountApplied)} substituted from your wallet
          {order.totalAmount > 0 ? ` (order ${formatAud(order.totalAmount)})` : ""}
        </Text>
      ) : null}
      <Text style={{ ...typography.caption, color: colors.muted, marginTop: spacing.xs }}>
        The store gets this order after payment.
      </Text>

      {error ? (
        <View style={{ marginTop: 12 }}>
          <StatusBanner type="error" message={error} />
        </View>
      ) : null}

      {confirming ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 16 }}>
          <ActivityIndicator color={colors.primary} />
          <Text style={{ ...typography.body, color: colors.text, flex: 1 }}>
            Payment received. Opening your confirmation…
          </Text>
        </View>
      ) : null}

      {loading && !confirming ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 16 }}>
          <ActivityIndicator color={colors.primary} />
          <Text style={{ ...typography.body, color: colors.muted, flex: 1 }}>Preparing secure payment…</Text>
        </View>
      ) : null}

      {!loading && !confirming && clientSecret && publishableKey && Platform.OS === "web" ? (
        <View style={{ marginTop: 16 }}>
          <WebStripePayment
            publishableKey={publishableKey}
            clientSecret={clientSecret}
            customerEmail={customerEmail}
            amountLabel={amountLabel}
            amountCents={amountCents}
            orderId={order.orderId}
            onPaid={() => {
              setConfirming(true);
              setError(null);
              onPaid();
            }}
            onError={(message) => setError(message || null)}
          />
        </View>
      ) : null}

      {!loading && !confirming && !clientSecret ? (
        <PrimaryButton label="Try again" onPress={() => setAttempt((n) => n + 1)} />
      ) : null}

      {!confirming ? (
        <Pressable
          onPress={onCancel}
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          style={{ marginTop: spacing.md, alignItems: "center", paddingVertical: 8 }}
        >
          <Text style={{ ...typography.body, color: colors.muted }}>Cancel</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}