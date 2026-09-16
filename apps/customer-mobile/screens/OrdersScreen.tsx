import React, { useState } from "react";
import { Alert, Image, Text, TextInput, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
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
import {
  formatVisitWhen,
  FULFILLMENT_LABELS,
  PAYMENT_LABELS,
  PAYMENT_STATUS_LABELS,
  type NormalizedOrder,
} from "../lib/normalize";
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

export type ReturnSubmitOpts = {
  reason: string;
  photoUri: string;
  refundToWallet: boolean;
};

type OrderDetailsScreenProps = {
  order: NormalizedOrder;
  loading: boolean;
  onPayOrder: (orderId: string) => void;
  onCancelOrder: (orderId: string) => void;
  onRequestReturn: (orderId: string, opts: ReturnSubmitOpts) => void;
  onShowAllOrders: () => void;
};

const RETURN_REASONS = [
  "Damaged / spoiled",
  "Wrong item",
  "Missing items",
  "Quality issue",
  "Other",
];

export function OrderDetailsScreen({
  order,
  loading,
  onPayOrder,
  onCancelOrder,
  onRequestReturn,
  onShowAllOrders,
}: OrderDetailsScreenProps) {
  const [returnOpen, setReturnOpen] = useState(false);
  const [reason, setReason] = useState(RETURN_REASONS[0]);
  const [customReason, setCustomReason] = useState("");
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [refundToWallet, setRefundToWallet] = useState(true);
  const isCod = order.paymentMethod === 1;
  const pendingReturn =
    order.returnRequestStatus === "Pending" ||
    order.returnRequestStatus === "0" ||
    order.statusLabel === "Return under review";

  async function pickPhoto() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Photos needed", "Allow photo access to attach return evidence.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
      allowsEditing: true,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      setPhotoUri(result.assets[0].uri);
    }
  }

  function submitReturn() {
    const finalReason =
      reason === "Other" ? customReason.trim() : reason;
    if (finalReason.length < 3) {
      Alert.alert("Reason required", "Please describe why you are returning this order.");
      return;
    }
    if (!photoUri) {
      Alert.alert("Photo required", "Add a photo of the items you want to return.");
      return;
    }
    onRequestReturn(order.orderId, {
      reason: finalReason,
      photoUri,
      refundToWallet: isCod ? true : refundToWallet,
    });
  }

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
      {pendingReturn ? (
        <Text style={typography.body}>
          Return under review
          {order.returnRequestReason ? ` — ${order.returnRequestReason}` : ""}. The store will approve or reject soon.
        </Text>
      ) : null}
      <Text style={typography.label}>Items</Text>
      {order.items.map((item) => (
        <Text key={`${item.productId}-${item.productName}`} style={typography.body}>
          · {item.productName} x {item.quantity}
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

      {returnOpen ? (
        <View style={{ gap: 10, marginTop: 12 }}>
          <Text style={typography.label}>Return request</Text>
          <Text style={typography.body}>Choose a reason and attach a photo. The store must approve before credit is issued.</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {RETURN_REASONS.map((r) => (
              <SecondaryButton
                key={r}
                label={r}
                compact
                onPress={() => setReason(r)}
              />
            ))}
          </View>
          <Text style={typography.body}>Selected: {reason}</Text>
          {reason === "Other" ? (
            <TextInput
              value={customReason}
              onChangeText={setCustomReason}
              placeholder="Describe the issue"
              style={{
                borderWidth: 1,
                borderColor: "#CBD5E1",
                borderRadius: 8,
                padding: 10,
                minHeight: 72,
                textAlignVertical: "top",
              }}
              multiline
            />
          ) : null}
          {!isCod ? (
            <View style={{ gap: 8 }}>
              <Text style={typography.body}>Refund to:</Text>
              <ButtonRow>
                <SecondaryButton
                  label={refundToWallet ? "Wallet ✓" : "Wallet"}
                  compact
                  onPress={() => setRefundToWallet(true)}
                />
                <SecondaryButton
                  label={!refundToWallet ? "Bank/card ✓" : "Bank/card"}
                  compact
                  onPress={() => setRefundToWallet(false)}
                />
              </ButtonRow>
            </View>
          ) : (
            <Text style={typography.body}>COD returns credit your store wallet after approval.</Text>
          )}
          {photoUri ? (
            <Image source={{ uri: photoUri }} style={{ width: "100%", height: 160, borderRadius: 8 }} />
          ) : null}
          <ButtonRow>
            <SecondaryButton label={photoUri ? "Change photo" : "Add photo"} onPress={() => void pickPhoto()} />
            <PrimaryButton label="Submit return" onPress={submitReturn} disabled={loading} />
            <SecondaryButton label="Cancel" onPress={() => setReturnOpen(false)} />
          </ButtonRow>
        </View>
      ) : null}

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
        {order.canRequestReturn && !returnOpen ? (
          <PrimaryButton label="Return order" onPress={() => setReturnOpen(true)} disabled={loading} />
        ) : null}
        <SecondaryButton label="All orders" onPress={onShowAllOrders} />
      </ButtonRow>
    </Card>
  );
}
