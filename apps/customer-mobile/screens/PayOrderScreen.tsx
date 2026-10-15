import React, { useEffect, useRef, useState } from "react";
import { InteractionManager, Platform, Pressable, Text, View } from "react-native";
import { WebStripePayment } from "../components/WebStripePayment";
import { Card, PrimaryButton, StatusBanner } from "../components/ui";
import { formatAud } from "../lib/currency";
import { confirmOrderPayment, createOrderPaymentSheet, presentNativePayment } from "../lib/stripeCheckout";
import { normalizeOrder, type NormalizedOrder } from "../lib/normalize";
import { FULFILLMENT_LABELS } from "../lib/normalize";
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
  const [amountDue, setAmountDue] = useState(order.amountDue > 0 ? order.amountDue : order.totalAmount);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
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
    const task = InteractionManager.runAfterInteractions(() => {
      void (async () => {
        setLoading(true);
        setError(null);
        try {
          try {
            const confirmed = normalizeOrder(
              await confirmOrderPayment(authedFetchRef.current, order.orderId)
            );
            if (!cancelled && (confirmed.paymentStatus === 2 || confirmed.paymentRequired === false)) {
              onPaidRef.current();
              return;
            }
          } catch {
            // Stripe has not confirmed yet — open the card form.
          }
          if (Platform.OS !== "web") {
            const outcome = await presentNativePayment(authedFetchRef.current, order.orderId, {
              customerEmail: customerEmailRef.current,
            });
            if (cancelled) return;
            if (outcome === "paid") onPaidRef.current();
            else onCancelRef.current();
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
              onPaidRef.current();
              return;
            }
            setError(message);
          }
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
    });
    return () => {
      cancelled = true;
      task.cancel();
    };
  }, [order.orderId]);

  const amountLabel = formatAud(amountDue);
  const amountCents = Math.max(0, Math.round(amountDue * 100));

  const fulfillment = FULFILLMENT_LABELS[order.fulfillmentType] ?? "Order";

  return (
    <Card>
      <Text style={{ ...typography.caption, color: colors.textSoft }}>{order.storeName}</Text>
      <Text style={{ ...typography.caption, color: colors.muted, marginTop: 2 }}>{fulfillment}</Text>
      <Text style={{ ...typography.display, marginTop: spacing.sm }}>{amountLabel}</Text>
      <Text style={{ ...typography.caption, color: colors.muted, marginTop: spacing.xs }}>
        The store gets this order after payment.
      </Text>

      {error ? (
        <View style={{ marginTop: 12 }}>
          <StatusBanner type="error" message={error} />
        </View>
      ) : null}

      {loading ? (
        <Text style={{ ...typography.body, color: colors.muted, marginTop: 16 }}>Preparing secure payment…</Text>
      ) : null}

      {!loading && clientSecret && publishableKey && Platform.OS === "web" ? (
        <View style={{ marginTop: 16 }}>
          <WebStripePayment
            publishableKey={publishableKey}
            clientSecret={clientSecret}
            customerEmail={customerEmail}
            amountLabel={amountLabel}
            amountCents={amountCents}
            orderId={order.orderId}
            onPaid={onPaid}
            onError={(message) => setError(message || null)}
          />
        </View>
      ) : null}

      {!loading && !clientSecret ? (
        <PrimaryButton label="Try again" onPress={() => setError("Reload and tap Pay again from your order.")} />
      ) : null}

      <Pressable
        onPress={onCancel}
        accessibilityRole="button"
        accessibilityLabel="Cancel"
        style={{ marginTop: spacing.md, alignItems: "center", paddingVertical: 8 }}
      >
        <Text style={{ ...typography.body, color: colors.muted }}>Cancel</Text>
      </Pressable>
    </Card>
  );
}