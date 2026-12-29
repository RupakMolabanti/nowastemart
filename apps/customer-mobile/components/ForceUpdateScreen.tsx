import React, { useState } from "react";
import { Image, Linking, Platform, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CUSTOMER_APP_NAME, CUSTOMER_BRAND_LOGO } from "../lib/brand";
import { colors, spacing, typography } from "../theme";
import { PrimaryButton, SecondaryButton } from "./ui";

export function ForceUpdateScreen({
  storeUrl,
  onRetry,
}: {
  storeUrl: string;
  onRetry: () => void;
}) {
  const [opening, setOpening] = useState(false);
  const storeName = Platform.OS === "ios" ? "App Store" : "Play Store";

  async function openStore() {
    setOpening(true);
    try {
      await Linking.openURL(storeUrl);
    } catch {
      // The retry button stays available if the store link cannot open.
    } finally {
      setOpening(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "right", "bottom", "left"]}>
      <View style={styles.card}>
        <Image source={CUSTOMER_BRAND_LOGO} style={styles.logo} accessibilityLabel={CUSTOMER_APP_NAME} />
        <Text style={styles.title}>Update {CUSTOMER_APP_NAME}</Text>
        <Text style={styles.body}>
          A new version is ready. Update the app to keep shopping. This version can no longer be used.
        </Text>
        <PrimaryButton
          label={opening ? `Opening ${storeName}…` : `Update in the ${storeName}`}
          onPress={() => void openStore()}
          disabled={opening}
        />
        <SecondaryButton label="I've updated" onPress={onRetry} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
    justifyContent: "center",
    padding: spacing.lg,
  },
  card: {
    gap: spacing.md,
    alignItems: "stretch",
  },
  logo: {
    width: 72,
    height: 72,
    alignSelf: "center",
    borderRadius: 16,
  },
  title: {
    ...typography.title,
    textAlign: "center",
    color: colors.text,
  },
  body: {
    ...typography.body,
    textAlign: "center",
    color: colors.textSoft,
    marginBottom: spacing.sm,
  },
});
