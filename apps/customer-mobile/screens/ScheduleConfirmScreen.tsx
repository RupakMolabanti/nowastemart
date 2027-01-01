import React from "react";
import { Text } from "react-native";
import { OrderTracker } from "../components/OrderTracker";
import {
  ButtonRow,
  Card,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
  VisitCard,
} from "../components/ui";
import { confirmAction } from "../lib/confirm";
import { APP_ONLY_OFFERS_NOTICE } from "../lib/copy";
import { formatAud } from "../lib/currency";
import {
  formatDeliveryAddress,
  formatVisitWhen,
  FULFILLMENT_LABELS,
  PAYMENT_LABELS,
  PAYMENT_STATUS_LABELS,
  type NormalizedOrder,
} from "../lib/normalize";
import { colors, typography } from "../theme";

type ScheduleConfirmScreenProps = {
  order: NormalizedOrder;
  loading: boolean;
  onPayOrder: (orderId: string) => void;
  onCancelOrder: (orderId: string) => void;
  onOpenOrderDetails: (orderId: string) => void;
  onBrowseDeals: () => void;
};

export function ScheduleConfirmScreen({
  order,
  loading,
  onPayOrder,
  onCancelOrder,
  onOpenOrderDetails,
  onBrowseDeals,
}: ScheduleConfirmScreenProps) {
  return (
    <Card>
      <Text style={typography.label}>Confirmed</Text>
      <SectionTitle>
        {order.paymentRequired && order.paymentStatus !== 2
          ? "Pay to confirm"
          : order.fulfillmentType !== 0
            ? "Order placed"
            : "Visit confirmed"}
      </SectionTitle>
      <Text style={typography.body}>
        {order.paymentRequired
          ? order.paymentStatus === 2
            ? "Payment received. The store has your order and will prepare it."
            : order.fulfillmentType === 0
              ? "Pay online now to confirm click & collect. Your list is sent to the supermarket only after payment succeeds."
              : order.serviceFeeOnline
                ? "Pay the service fee and item amount by card now to confirm your order. You pay the store price in cash on delivery. The store is notified after that card payment."
                : "Pay online now to confirm your order. The store is notified after payment succeeds."
          : order.fulfillmentType !== 0
            ? "The store has been notified and will prepare your delivery."
            : "Payment received. The store has your click & collect list — show this Inficart order at the counter so your app price is applied."}
      </Text>
      <Text style={{ ...typography.caption, color: colors.muted, marginTop: 6 }}>{APP_ONLY_OFFERS_NOTICE}</Text>
      {order.fulfillmentType !== 0 ? (
        <>
          <Text style={{ ...typography.label, marginTop: 12 }}>Delivering to</Text>
          <Text style={{ ...typography.body, color: colors.text, marginTop: 4 }}>
            {formatDeliveryAddress(order.deliveryAddress, { includePhone: true }) ||
              "Delivery address was not returned for this order."}
          </Text>
        </>
      ) : null}
      {!order.paymentRequired || order.paymentStatus === 2 ? (
        <OrderTracker status={order.status} fulfillmentType={order.fulfillmentType} />
      ) : null}
      <Text style={typography.body}>
        Status: {order.statusLabel} · {FULFILLMENT_LABELS[order.fulfillmentType] ?? "Order"} ·{" "}
        {PAYMENT_LABELS[order.paymentMethod] ?? "Payment"} ·{" "}
        {order.serviceFeeOnline
          ? `${formatAud(order.amountDue)} cash on delivery + ${formatAud(order.onlinePaymentAmount > 0 ? order.onlinePaymentAmount : order.platformFeeAmount + order.itemMarkupAmount)} paid by card${order.walletAmountApplied > 0 ? ` (${formatAud(order.walletAmountApplied)} wallet substituted)` : ""}`
          : order.walletAmountApplied > 0
            ? `${formatAud(order.amountDue)} due (${formatAud(order.walletAmountApplied)} wallet substituted from ${formatAud(order.totalAmount)})`
            : formatAud(order.totalAmount)}
        {!order.serviceFeeOnline && order.walletAmountApplied <= 0 && (order.deliveryFee > 0 || order.platformFeeAmount > 0)
          ? ` (incl.${order.deliveryFee > 0 ? ` ${formatAud(order.deliveryFee)} delivery` : ""}${order.platformFeeAmount > 0 ? ` ${formatAud(order.platformFeeAmount)} service fee` : ""})`
          : ""}
      </Text>
      {order.paymentRequired ? (
        <Text style={typography.body}>
          Payment status: {PAYMENT_STATUS_LABELS[order.paymentStatus] ?? "Pending"}
        </Text>
      ) : null}
      <VisitCard
        storeName={order.storeName}
        when={formatVisitWhen(order.plannedPickupAtUtc ?? order.deliveryEtaUtc ?? order.placedAtUtc)}
        status={order.statusLabel}
        items={order.items}
        onPress={() => onOpenOrderDetails(order.orderId)}
      />
      <ButtonRow>
        {order.paymentRequired && order.paymentStatus !== 2 ? (
          <PrimaryButton
            label={loading ? "Opening payment…" : "Pay now"}
            onPress={() => onPayOrder(order.orderId)}
            disabled={loading}
          />
        ) : null}
        {order.canCancel ? (
          <SecondaryButton
            label="Cancel order"
            onPress={() => {
              void confirmAction(
                "Cancel order?",
                order.paymentRequired && order.paymentStatus !== 2
                  ? "This unpaid order will be cancelled. The store was not notified yet."
                  : order.serviceFeeOnline
                    ? "The store will be notified. The app service fee you paid by card is not refunded."
                    : "The store will be notified. What you already paid, except the app service fee, is added as store credit for this shop.",
                "Cancel order",
                "Keep order"
              ).then((ok) => {
                if (ok) onCancelOrder(order.orderId);
              });
            }}
          />
        ) : null}
        <PrimaryButton label="Order details" onPress={() => onOpenOrderDetails(order.orderId)} />
        <SecondaryButton label="Browse deals" onPress={onBrowseDeals} />
      </ButtonRow>
    </Card>
  );
}
