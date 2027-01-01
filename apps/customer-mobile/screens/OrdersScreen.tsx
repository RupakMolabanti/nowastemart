import React, { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Image, Linking, Platform, Text, TextInput, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { OrderTracker } from "../components/OrderTracker";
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
import { DateField } from "../components/DateTimeFields";
import { formatAud } from "../lib/currency";
import { confirmAction } from "../lib/confirm";
import { formatDeliveryPreference } from "../lib/deliveryPrefs";
import { toCustomerProductName } from "../lib/displayName";
import {
  formatDeliveryAddress,
  formatVisitWhen,
  FULFILLMENT_LABELS,
  PAYMENT_LABELS,
  PAYMENT_STATUS_LABELS,
  type NormalizedOrder,
} from "../lib/normalize";
import { colors, typography } from "../theme";

export type SpendPeriod = "7d" | "30d" | "month" | "year" | "all" | "custom";

export type SpendQuery = {
  period: SpendPeriod;
  from?: string;
  to?: string;
};

const SPEND_PERIODS: { key: SpendPeriod; label: string }[] = [
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
  { key: "month", label: "This month" },
  { key: "year", label: "This year" },
  { key: "all", label: "All" },
  { key: "custom", label: "Custom" },
];

function toDateValue(d: Date): string {
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${mo}-${day}`;
}

function defaultCustomRange(): { from: string; to: string } {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 30);
  return { from: toDateValue(from), to: toDateValue(to) };
}

function parseDay(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function todayDate(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function periodBounds(period: SpendPeriod, from: string, to: string): { start: Date | null; end: Date | null } {
  const now = new Date();
  if (period === "7d") return { start: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000), end: null };
  if (period === "30d") return { start: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000), end: null };
  if (period === "month") return { start: new Date(now.getFullYear(), now.getMonth(), 1), end: null };
  if (period === "year") return { start: new Date(now.getFullYear(), 0, 1), end: null };
  if (period === "custom") {
    const start = parseDay(from);
    const endDay = parseDay(to);
    if (!start || !endDay || start > endDay) return { start: null, end: null };
    const end = new Date(endDay.getFullYear(), endDay.getMonth(), endDay.getDate() + 1);
    return { start, end };
  }
  return { start: null, end: null };
}

function orderInPeriod(order: NormalizedOrder, start: Date | null, end: Date | null): boolean {
  if (!start && !end) return true;
  const placed = new Date(order.placedAtUtc);
  if (Number.isNaN(placed.getTime())) return false;
  if (start && placed < start) return false;
  if (end && placed >= end) return false;
  return true;
}

function countsAsSpent(order: NormalizedOrder): boolean {
  const status = order.status;
  if (
    status === "Cancelled" ||
    status === "5" ||
    status === "Unavailable" ||
    status === "8" ||
    status === "Returned" ||
    status === "7"
  ) {
    return false;
  }
  if (order.refundedToWallet || order.paymentStatus === 4 || order.paymentStatus === 3) return false;
  if (order.paymentStatus === 2) return true;
  return order.paymentStatus === 0 && (status === "Delivered" || status === "4");
}

type PickupVisitsScreenProps = {
  orders: NormalizedOrder[];
  loading: boolean;
  spentTotal?: number | null;
  spentOrderCount?: number | null;
  onPeriodChange?: (query: SpendQuery) => void;
  onOpenOrderDetails: (orderId: string, opts?: { openReturn?: boolean }) => void;
  onPayOrder: (orderId: string) => void;
  onCancelOrder: (orderId: string) => void;
};

export function PickupVisitsScreen({
  orders,
  loading,
  spentTotal = null,
  spentOrderCount = null,
  onPeriodChange,
  onOpenOrderDetails,
  onPayOrder,
  onCancelOrder,
}: PickupVisitsScreenProps) {
  const [period, setPeriod] = useState<SpendPeriod>("30d");
  const initialRange = useRef(defaultCustomRange());
  const [customFrom, setCustomFrom] = useState(initialRange.current.from);
  const [customTo, setCustomTo] = useState(initialRange.current.to);
  const reportedPeriod = useRef(false);
  useEffect(() => {
    if (reportedPeriod.current) return;
    reportedPeriod.current = true;
    onPeriodChange?.({ period: "30d" });
  }, [onPeriodChange]);
  const visibleOrders = useMemo(() => {
    const bounds = periodBounds(period, customFrom, customTo);
    if (period === "custom" && (!bounds.start || !bounds.end)) return [];
    return orders.filter((order) => orderInPeriod(order, bounds.start, bounds.end));
  }, [orders, period, customFrom, customTo]);
  const spent = useMemo(
    () => visibleOrders.reduce((sum, order) => (countsAsSpent(order) ? sum + order.totalAmount : sum), 0),
    [visibleOrders]
  );
  const localSpentCount = visibleOrders.filter(countsAsSpent).length;
  const shownSpent = spentTotal ?? spent;
  const shownCount = spentOrderCount ?? localSpentCount;
  const today = todayDate();
  const fromDay = parseDay(customFrom);
  const toDay = parseDay(customTo);
  const fromMax = toDay && toDay < today ? toDay : today;

  return (
    <Card>
      <Text style={typography.label}>History</Text>
      <SectionTitle>My orders</SectionTitle>
      <Text style={typography.body}>Tap an order for live details. Status refreshes every few seconds.</Text>
      <ButtonRow>
        {SPEND_PERIODS.map((item) => (
          <SecondaryButton
            key={item.key}
            label={item.label}
            compact
            active={period === item.key}
            onPress={() => {
              setPeriod(item.key);
              onPeriodChange?.(
                item.key === "custom" ? { period: item.key, from: customFrom, to: customTo } : { period: item.key }
              );
            }}
          />
        ))}
      </ButtonRow>
      {period === "custom" ? (
        <View style={{ gap: 10 }}>
          <DateField
            label="From"
            value={customFrom}
            maximumDate={fromMax}
            onChange={(value) => {
              const todayValue = toDateValue(today);
              let nextFrom = value > todayValue ? todayValue : value;
              let nextTo = customTo;
              if (nextTo && nextFrom > nextTo) nextTo = nextFrom;
              setCustomFrom(nextFrom);
              if (nextTo !== customTo) setCustomTo(nextTo);
              if (nextFrom && nextTo) onPeriodChange?.({ period: "custom", from: nextFrom, to: nextTo });
            }}
          />
          <DateField
            label="To"
            value={customTo}
            minimumDate={fromDay ?? undefined}
            maximumDate={today}
            onChange={(value) => {
              const todayValue = toDateValue(today);
              let nextTo = value > todayValue ? todayValue : value;
              let nextFrom = customFrom;
              if (nextFrom && nextFrom > nextTo) nextFrom = nextTo;
              setCustomTo(nextTo);
              if (nextFrom !== customFrom) setCustomFrom(nextFrom);
              if (nextFrom && nextTo) onPeriodChange?.({ period: "custom", from: nextFrom, to: nextTo });
            }}
          />
        </View>
      ) : null}
      <Text style={{ ...typography.caption, marginTop: 4 }}>Total spent</Text>
      <Text style={{ ...typography.title, color: colors.text }}>{formatAud(shownSpent)}</Text>
      <Text style={typography.caption}>
        {shownCount} paid order{shownCount === 1 ? "" : "s"} in this period
      </Text>
      {orders.length === 0 ? (
        <EmptyState title="No orders yet" hint="Your pickup and delivery orders will appear here." />
      ) : visibleOrders.length === 0 ? (
        <EmptyState title="No orders in this period" hint="Try a longer time range." />
      ) : (
        visibleOrders.map((order) => (
          <View key={order.orderId} style={{ gap: 6, marginBottom: 10 }}>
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
              {order.canRequestReturn ? (
                <SecondaryButton
                  label="Return"
                  compact
                  onPress={() => onOpenOrderDetails(order.orderId, { openReturn: true })}
                  disabled={loading}
                />
              ) : null}
              {order.paymentRequired && order.paymentStatus !== 2 && order.statusLabel !== "Cancelled" ? (
                <PrimaryButton label="Pay now" onPress={() => onPayOrder(order.orderId)} disabled={loading} />
              ) : null}
              {order.canCancel ? (
                <SecondaryButton
                  label="Cancel"
                  compact
                  onPress={() => {
                    void confirmAction(
                      "Cancel order?",
                      "The store will be notified. What you already paid, except the app service fee, is added as store credit for this shop.",
                      "Cancel",
                      "Keep"
                    ).then((ok) => {
                      if (ok) onCancelOrder(order.orderId);
                    });
                  }}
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
  initialReturnOpen?: boolean;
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

function returnGatingHint(order: NormalizedOrder): string | null {
  if (order.canRequestReturn) return null;
  const label = (order.statusLabel || "").toLowerCase();
  if (label.includes("cancel") || label.includes("return")) return null;
  if (label.includes("deliver") || label.includes("picked") || label.includes("complete")) {
    return "Returns need the order marked Delivered and paid (or pay-in-store not required).";
  }
  if (
    label.includes("out for") ||
    label.includes("ready") ||
    label.includes("process") ||
    label.includes("confirm") ||
    label.includes("prepar")
  ) {
    return "Return available after the order is Delivered and paid.";
  }
  return null;
}

export function OrderDetailsScreen({
  order,
  loading,
  initialReturnOpen = false,
  onPayOrder,
  onCancelOrder,
  onRequestReturn,
  onShowAllOrders,
}: OrderDetailsScreenProps) {
  const [returnOpen, setReturnOpen] = useState(initialReturnOpen && order.canRequestReturn);
  const [reason, setReason] = useState(RETURN_REASONS[0]);
  const [customReason, setCustomReason] = useState("");
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [refundToWallet, setRefundToWallet] = useState(true);
  const isCod = order.paymentMethod === 1;
  const pendingReturn =
    order.returnRequestStatus === "Pending" ||
    order.returnRequestStatus === "0" ||
    order.statusLabel === "Return under review";
  const gatingHint = returnGatingHint(order);
  const finalReason = reason === "Other" ? customReason.trim() : reason;
  const canSubmitReturn = finalReason.length >= 3 && Boolean(photoUri);

  useEffect(() => {
    if (initialReturnOpen && order.canRequestReturn) {
      setReturnOpen(true);
    }
  }, [initialReturnOpen, order.canRequestReturn, order.orderId]);

  async function pickPhoto() {
    if (Platform.OS === "web") {
      Alert.alert(
        "Use the phone app",
        "Return photos must be submitted from the mobile app or Expo Go — not the web preview."
      );
      return;
    }

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.7,
        allowsEditing: false,
      });

      if (!result.canceled && result.assets[0]?.uri) {
        setPhotoUri(result.assets[0].uri);
      }
    } catch {
      Alert.alert("Could not open photos", "Try again or choose a different photo.");
    }
  }

  function submitReturn() {
    if (Platform.OS === "web") {
      Alert.alert(
        "Use the phone app",
        "Return photos must be submitted from the mobile app or Expo Go."
      );
      return;
    }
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
      {!order.paymentRequired || order.paymentStatus === 2 ? (
        <OrderTracker status={order.status} fulfillmentType={order.fulfillmentType} />
      ) : null}
      <Text style={typography.body}>
        {FULFILLMENT_LABELS[order.fulfillmentType] ?? "Order"} · {PAYMENT_LABELS[order.paymentMethod] ?? "Payment"}
      </Text>
      <Text style={typography.body}>
        Placed {formatVisitWhen(order.placedAtUtc)}
        {order.plannedPickupAtUtc ? ` · Pickup ${formatVisitWhen(order.plannedPickupAtUtc)}` : ""}
        {order.deliveryEtaUtc ? ` · ETA ${formatVisitWhen(order.deliveryEtaUtc)}` : ""}
      </Text>
      {order.fulfillmentType !== 0 ? (
        <>
          <Text style={typography.label}>Delivering to</Text>
          <Text style={{ ...typography.body, color: colors.text }}>
            {formatDeliveryAddress(order.deliveryAddress, { includePhone: true }) ||
              "Delivery address unavailable."}
          </Text>
        </>
      ) : null}
      {order.customerNotes ? <Text style={typography.body}>Note: {order.customerNotes}</Text> : null}
      <Text style={typography.body}>
        {order.allowBrandSubstitution
          ? "Substitutions: OK to use another brand if unavailable"
          : "Substitutions: Stick to the ordered brand"}
      </Text>
      {formatDeliveryPreference(order.deliveryPreference, order.deliveryPreferenceNote) ? (
        <Text style={typography.body}>
          Delivery: {formatDeliveryPreference(order.deliveryPreference, order.deliveryPreferenceNote)}
        </Text>
      ) : null}
      {order.fulfillmentType === 2 ? (
        <>
          <Text style={typography.body}>
            {order.thirdPartySupportReference
              ? `DoorDash support ID: ${order.thirdPartySupportReference}`
              : "A DoorDash driver is requested after the store packs your order."}
          </Text>
          {order.thirdPartyTrackingUrl ? (
            <SecondaryButton
              label="Track DoorDash driver"
              onPress={() => void Linking.openURL(order.thirdPartyTrackingUrl!)}
            />
          ) : null}
        </>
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
      {gatingHint ? <Text style={typography.body}>{gatingHint}</Text> : null}
      <Text style={typography.label}>Items</Text>
      {order.items.map((item) => (
        <Text key={`${item.productId}-${item.productName}`} style={typography.body}>
          · {toCustomerProductName(item.productName)} x {item.quantity}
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
        itemMarkupAmount={order.itemMarkupAmount}
        fulfillmentLabel={FULFILLMENT_LABELS[order.fulfillmentType]}
        paymentLabel={PAYMENT_LABELS[order.paymentMethod]}
        addressSummary={
          order.fulfillmentType === 0
            ? undefined
            : formatDeliveryAddress(order.deliveryAddress) || undefined
        }
        itemCount={order.items.reduce((sum, item) => sum + item.quantity, 0)}
        walletAmountApplied={order.walletAmountApplied}
        serviceFeeOnline={order.serviceFeeOnline}
      />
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
            <PrimaryButton
              label="Submit return"
              onPress={submitReturn}
              disabled={loading || !canSubmitReturn}
            />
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
            onPress={() => {
              void confirmAction(
                "Cancel order?",
                "The store will be notified. What you already paid, except the app service fee, is added as store credit for this shop.",
                "Cancel order",
                "Keep order"
              ).then((ok) => {
                if (ok) onCancelOrder(order.orderId);
              });
            }}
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
