import React from "react";
import { Alert, Text, View } from "react-native";
import {
  ButtonRow,
  Card,
  CartSummary,
  EmptyState,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
  VisitCard,
} from "../components/ui";
import { formatAud } from "../lib/currency";
import { formatDeliveryPreference } from "../lib/deliveryPrefs";
import { formatVisitWhen, FULFILLMENT_LABELS, PAYMENT_LABELS, PAYMENT_STATUS_LABELS, type NormalizedOrder } from "../lib/normalize";
import { typography } from "../theme";

type PickupVisitsScreenProps = {
  orders: NormalizedOrder[];
  loading: boolean;
  onOpenOrderDetails: (orderId: string) => void;
  onPayOrder: (orderId: string) => void;
  onCancelOrder: (orderId: string) => void;
};

export function PickupVisitsScreen({
  orders,
  loading,
  onOpenOrderDetails,
  onPayOrder,
  onCancelOrder,
}: PickupVisitsScreenProps) {
  return (
    <Card>
      <Text style={typography.label}>History</Text>
      <SectionTitle>My orders</SectionTitle>
      <Text style={typography.body}>Tap an order for live details. Status refreshes every few seconds.</Text>
      {orders.length === 0 ? (
        <EmptyState title="No orders yet" hint="Your pickup and delivery orders will appear here." />
      ) : (
        orders.map((order) => (
          <View key={order.orderId} style={{ gap: 10, marginBottom: 12 }}>
            <VisitCard
              storeName={`${order.storeName} · ${FULFILLMENT_LABELS[order.fulfillmentType] ?? "Order"}`}
              when={formatVisitWhen(order.plannedPickupAtUtc ?? order.deliveryEtaUtc ?? order.placedAtUtc)}
              status={order.statusLabel}
              items={order.items}
              onPress={() => onOpenOrderDetails(order.orderId)}
            />
            <Text style={typography.body}>
              {formatAud(order.totalAmount)}
              {order.paymentRequired
                ? ` · ${PAYMENT_STATUS_LABELS[order.paymentStatus] ?? "Payment pending"}`
                : ""}
            </Text>
            <ButtonRow>
              <SecondaryButton label="Details" onPress={() => onOpenOrderDetails(order.orderId)} compact />
              {order.paymentRequired && order.paymentStatus !== 2 && order.statusLabel !== "Cancelled" ? (
                <PrimaryButton label="Pay now" onPress={() => onPayOrder(order.orderId)} disabled={loading} />
              ) : null}
              {order.canCancel ? (
                <SecondaryButton
                  label="Cancel"
                  compact
                  onPress={() =>
                    Alert.alert("Cancel order?", "The store will be notified.", [
                      { text: "Keep", style: "cancel" },
                      { text: "Cancel", style: "destructive", onPress: () => onCancelOrder(order.orderId) },
                    ])
                  }
                />
              ) : null}
            </ButtonRow>
          </View>
        ))
      )}
    </Card>
  );
}

type OrderDetailsScreenProps = {
  order: NormalizedOrder;
  loading: boolean;
  onPayOrder: (orderId: string) => void;
  onCancelOrder: (orderId: string) => void;
  onRequestReturn: (orderId: string, toWallet: boolean) => void;
  onShowAllOrders: () => void;
};

export function OrderDetailsScreen({
  order,
  loading,
  onPayOrder,
  onCancelOrder,
  onRequestReturn,
  onShowAllOrders,
}: OrderDetailsScreenProps) {
  return (
    <Card>
      <Text style={typography.label}>Live status</Text>
      <SectionTitle>{order.storeName}</SectionTitle>
      <Text style={{ ...typography.label, fontSize: 18, marginVertical: 6 }}>{order.statusLabel}</Text>
      <Text style={typography.body}>
        {FULFILLMENT_LABELS[order.fulfillmentType] ?? "Order"} · {PAYMENT_LABELS[order.paymentMethod] ?? "Payment"}
      </Text>
      <Text style={typography.body}>
        Placed {formatVisitWhen(order.placedAtUtc)}
        {order.plannedPickupAtUtc ? ` · Pickup ${formatVisitWhen(order.plannedPickupAtUtc)}` : ""}
        {order.deliveryEtaUtc ? ` · ETA ${formatVisitWhen(order.deliveryEtaUtc)}` : ""}
      </Text>
      {order.deliveryAddress ? (
        <Text style={typography.body}>
          Deliver to {[order.deliveryAddress.line1, order.deliveryAddress.city, order.deliveryAddress.postalCode]
            .filter(Boolean)
            .join(", ")}
          {order.deliveryAddress.phone ? ` · ${order.deliveryAddress.phone}` : ""}
        </Text>
      ) : null}
      {order.customerNotes ? <Text style={typography.body}>Note: {order.customerNotes}</Text> : null}
      {formatDeliveryPreference(order.deliveryPreference, order.deliveryPreferenceNote) ? (
        <Text style={typography.body}>
          Delivery: {formatDeliveryPreference(order.deliveryPreference, order.deliveryPreferenceNote)}
        </Text>
      ) : null}
      {order.unavailableCreditAmount > 0 ? (
        <Text style={typography.body}>
          Store credit issued: {formatAud(order.unavailableCreditAmount)} (use at {order.storeName})
        </Text>
      ) : null}
      <Text style={typography.label}>Items</Text>
      {order.items.map((item) => (
        <Text key={`${item.productId}-${item.productName}`} style={typography.body}>
          • {item.productName} × {item.quantity}
          {item.discountedUnitPrice > 0 || item.unitPrice > 0
            ? ` · ${formatAud((item.discountedUnitPrice || item.unitPrice) * item.quantity)}`
            : ""}
        </Text>
      ))}
      <CartSummary
        subtotal={
          order.subtotalAmount
            ? Math.max(0, order.subtotalAmount - order.discountAmount)
            : Math.max(0, order.totalAmount - order.deliveryFee - order.platformFeeAmount)
        }
        deliveryFee={order.deliveryFee}
        platformFee={order.platformFeeAmount}
        fulfillmentLabel={FULFILLMENT_LABELS[order.fulfillmentType]}
        paymentLabel={PAYMENT_LABELS[order.paymentMethod]}
        addressSummary={
          order.deliveryAddress
            ? [order.deliveryAddress.line1, order.deliveryAddress.city].filter(Boolean).join(", ")
            : undefined
        }
        itemCount={order.items.reduce((sum, item) => sum + item.quantity, 0)}
      />
      {order.walletAmountApplied > 0 ? (
        <Text style={typography.body}>Wallet used: {formatAud(order.walletAmountApplied)}</Text>
      ) : null}
      {order.refundedToWallet ? <Text style={typography.body}>Refund credited to your wallet.</Text> : null}
      {order.paymentRequired ? (
        <Text style={typography.body}>
          {PAYMENT_STATUS_LABELS[order.paymentStatus] ?? "Payment pending"} · Updates refresh automatically
        </Text>
      ) : (
        <Text style={typography.body}>Status updates refresh automatically while this screen is open.</Text>
      )}
      <ButtonRow>
        {order.paymentRequired && order.paymentStatus !== 2 && order.statusLabel !== "Cancelled" ? (
          <PrimaryButton label="Pay now" onPress={() => onPayOrder(order.orderId)} disabled={loading} />
        ) : null}
        {order.canCancel ? (
          <SecondaryButton
            label="Cancel order"
            onPress={() =>
              Alert.alert("Cancel order?", "The store will be notified.", [
                { text: "Keep order", style: "cancel" },
                { text: "Cancel order", style: "destructive", onPress: () => onCancelOrder(order.orderId) },
              ])
            }
          />
        ) : null}
        {order.canRequestReturn ? (
          <PrimaryButton
            label="Return order"
            onPress={() =>
              Alert.alert(
                "Return this order?",
                "Choose how you want your refund. Wallet credit can be used on your next order.",
                [
                  { text: "Keep order", style: "cancel" },
                  { text: "Refund to wallet", onPress: () => onRequestReturn(order.orderId, true) },
                  { text: "Refund to bank/card", onPress: () => onRequestReturn(order.orderId, false) },
                ]
              )
            }
            disabled={loading}
          />
        ) : null}
        <SecondaryButton label="All orders" onPress={onShowAllOrders} />
      </ButtonRow>
    </Card>
  );
}

