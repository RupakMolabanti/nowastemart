import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { CUSTOMER_APP_NAME, CUSTOMER_BRAND_MARK } from "../lib/brand";
import { colors, radii, shadows, spacing, typography } from "../theme";

export function AppTopBar({
  title,
  subtitle,
  onBack,
  onSignOut,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  onSignOut?: () => void;
}) {
  return (
    <View style={styles.topBar}>
      <View style={styles.topBarRow}>
        {onBack ? (
          <Pressable onPress={onBack} style={styles.topBarBack} hitSlop={8}>
            <Text style={styles.topBarBackText}>←</Text>
          </Pressable>
        ) : (
          <View style={styles.topBarMark}>
            <Text style={styles.topBarMarkText}>{CUSTOMER_BRAND_MARK}</Text>
          </View>
        )}
        <View style={styles.topBarTitles}>
          <Text style={styles.topBarTitle} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.topBarSubtitle} numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {onSignOut ? (
          <Pressable onPress={onSignOut} style={styles.signOutBtn}>
            <Text style={styles.signOutText}>Sign out</Text>
          </Pressable>
        ) : (
          <View style={styles.topBarSpacer} />
        )}
      </View>
    </View>
  );
}

export function AuthHero() {
  return (
    <View style={styles.authHero}>
      <View style={styles.authLogo}>
        <Text style={styles.authLogoText}>{CUSTOMER_BRAND_MARK}</Text>
      </View>
      <Text style={styles.authTitle}>{CUSTOMER_APP_NAME}</Text>
      <Text style={styles.authTagline}>Save on near-expiry groceries near you</Text>
    </View>
  );
}

export function QuickActionGrid({
  onSearch,
  onScan,
  onImperfect,
  onAi,
  onNearby,
}: {
  onSearch: () => void;
  onScan: () => void;
  onImperfect: () => void;
  onAi: () => void;
  onNearby: () => void;
}) {
  const actions = [
    { label: "Search", hint: "Find deals", onPress: onSearch },
    { label: "Scan", hint: "Barcode", onPress: onScan },
    { label: "Imperfect", hint: "Clearance", onPress: onImperfect },
    { label: "AI guide", hint: "Ask", onPress: onAi },
    { label: "Near me", hint: "Stores", onPress: onNearby },
  ];

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickRow}>
      {actions.map((action) => (
        <Pressable
          key={action.label}
          onPress={action.onPress}
          style={({ pressed }) => [styles.quickTile, pressed && styles.quickTilePressed]}
        >
          <Text style={styles.quickLabel}>{action.label}</Text>
          <Text style={styles.quickHint}>{action.hint}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function FeedHeader({
  label,
  title,
  description,
}: {
  label: string;
  title: string;
  description?: string;
}) {
  return (
    <View style={styles.feedHeader}>
      <Text style={typography.label}>{label}</Text>
      <Text style={styles.feedTitle}>{title}</Text>
      {description ? <Text style={typography.body}>{description}</Text> : null}
    </View>
  );
}

export function ScreenBody({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[styles.screenBody, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  topBar: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    borderBottomLeftRadius: radii.lg,
    borderBottomRightRadius: radii.lg,
    ...shadows.nav,
  },
  topBarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  topBarBack: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  topBarBackText: {
    color: colors.onPrimary,
    fontSize: 20,
    fontWeight: "600",
  },
  topBarMark: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  topBarMarkText: {
    color: colors.onPrimary,
    fontSize: 18,
    fontWeight: "700",
  },
  topBarTitles: {
    flex: 1,
    gap: 2,
  },
  topBarTitle: {
    color: colors.onPrimary,
    fontSize: 18,
    fontWeight: "700",
  },
  topBarSubtitle: {
    color: "rgba(255,255,255,0.82)",
    fontSize: 12,
    lineHeight: 16,
  },
  topBarSpacer: {
    width: 64,
  },
  signOutBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  signOutText: {
    color: colors.onPrimary,
    fontSize: 12,
    fontWeight: "600",
  },
  authHero: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  authLogo: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.card,
  },
  authLogoText: {
    color: colors.onPrimary,
    fontSize: 32,
    fontWeight: "700",
  },
  authTitle: {
    fontSize: 28,
    fontWeight: "700",
    color: colors.text,
  },
  authTagline: {
    fontSize: 14,
    color: colors.muted,
    textAlign: "center",
    maxWidth: 280,
    lineHeight: 20,
  },
  quickRow: {
    gap: spacing.sm,
    paddingVertical: 2,
  },
  quickTile: {
    minWidth: 104,
    backgroundColor: colors.bgSurface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 14,
    paddingHorizontal: 14,
    ...shadows.card,
  },
  quickTilePressed: {
    backgroundColor: colors.primaryDim,
    borderColor: colors.borderAccent,
  },
  quickLabel: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: "700",
  },
  quickHint: {
    color: colors.muted,
    fontSize: 11,
    marginTop: 2,
  },
  feedHeader: {
    gap: 4,
    marginBottom: 4,
  },
  feedTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.text,
  },
  screenBody: {
    gap: spacing.md,
  },
});
