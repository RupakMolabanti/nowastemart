import React from "react";
import { Text, View, StyleSheet } from "react-native";
import { colors, spacing, typography, fonts } from "../theme";

const PICKUP_STEPS = ["Order placed", "Store accepted", "Packing", "Ready to collect", "Collected"];
const DELIVERY_STEPS = ["Order placed", "Store accepted", "Packing", "On the way", "Arrived", "Delivered"];

function currentStep(status: string, fulfillmentType: number): number {
  const pickup = fulfillmentType === 0;
  const index: Record<string, number> = pickup
    ? {
        Placed: 0,
        "0": 0,
        Confirmed: 1,
        "6": 1,
        Processing: 2,
        "1": 2,
        ReadyForPickup: 3,
        "2": 3,
        Delivered: 4,
        "4": 4,
      }
    : {
        Placed: 0,
        "0": 0,
        Confirmed: 1,
        "6": 1,
        Processing: 2,
        "1": 2,
        OutForDelivery: 3,
        "3": 3,
        Arrived: 4,
        "10": 4,
        Delivered: 5,
        "4": 5,
      };
  return index[status] ?? 0;
}

export function OrderTracker({
  status,
  fulfillmentType,
}: {
  status: string;
  fulfillmentType: number;
}) {
  if (
    status === "Cancelled" ||
    status === "5" ||
    status === "Unavailable" ||
    status === "8" ||
    status === "Returned" ||
    status === "7" ||
    status === "ReturnRequested" ||
    status === "9"
  ) {
    return null;
  }

  const steps = fulfillmentType === 0 ? PICKUP_STEPS : DELIVERY_STEPS;
  const current = currentStep(status, fulfillmentType);

  return (
    <View style={styles.wrap}>
      {steps.map((label, index) => {
        const done = index < current;
        const active = index === current;
        const last = index === steps.length - 1;
        return (
          <View key={label} style={styles.row}>
            <View style={styles.rail}>
              <View style={[styles.dot, (done || active) && styles.dotOn, active && styles.dotCurrent]} />
              {last ? null : <View style={[styles.line, done && styles.lineOn]} />}
            </View>
            <Text style={[styles.label, (done || active) && styles.labelOn, active && styles.labelCurrent]}>
              {label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  rail: {
    width: 16,
    alignItems: "center",
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    backgroundColor: colors.bg,
    marginTop: 3,
  },
  dotOn: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  dotCurrent: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 3,
    borderColor: colors.primaryMuted,
    backgroundColor: colors.bg,
  },
  line: {
    width: 2,
    height: 18,
    backgroundColor: colors.border,
  },
  lineOn: {
    backgroundColor: colors.primary,
  },
  label: {
    ...typography.body,
    color: colors.muted,
    paddingBottom: 10,
  },
  labelOn: {
    color: colors.text,
  },
  labelCurrent: {
    fontFamily: fonts.bold,
  },
});
