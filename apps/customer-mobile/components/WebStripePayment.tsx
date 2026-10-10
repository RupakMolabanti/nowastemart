import React from "react";
import { Text, View } from "react-native";
import { colors, typography } from "../theme";

/** Native stub - in-app Stripe Elements are web-only. */
export function WebStripePayment(_props: {
  publishableKey: string;
  clientSecret: string;
  customerEmail?: string;
  amountLabel: string;
  amountCents: number;
  orderId?: string;
  onPaid: () => void;
  onError: (message: string) => void;
}) {
  return (
    <View>
      <Text style={{ ...typography.body, color: colors.muted }}>
        Card payment UI is available in the web app.
      </Text>
    </View>
  );
}