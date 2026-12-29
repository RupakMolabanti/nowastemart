import React, { useEffect, useRef, useState } from "react";
import { Keyboard, Platform, Pressable, StyleSheet, Text, TextInput, View, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { CUSTOMER_APP_NAME, CUSTOMER_APP_TAGLINE, CUSTOMER_BRAND_LOGO, CUSTOMER_BRAND_WORDMARK } from "../lib/brand";
import { colors, radii, shadows, spacing, typography } from "../theme";

export function HomeLogoLink({ onPress, inline = false }: { onPress: () => void; inline?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="InfiCart home"
      hitSlop={8}
      style={[styles.homeLogoLink, inline ? styles.homeLogoInline : null]}
    >
      <Image source={CUSTOMER_BRAND_LOGO} style={styles.topBarMarkImage} contentFit="contain" />
    </Pressable>
  );
}

export function GroupsHeaderButton({
  onPress,
  active = false,
  tone = "light",
}: {
  onPress: () => void;
  active?: boolean;
  tone?: "light" | "chrome";
}) {
  const chrome = tone === "chrome";
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Group Cart"
      hitSlop={8}
      style={[
        styles.groupsBtn,
        chrome ? styles.groupsBtnChrome : styles.groupsBtnLight,
        active ? (chrome ? styles.groupsBtnChromeActive : styles.groupsBtnLightActive) : null,
      ]}
    >
      <Ionicons name={active ? "people" : "people-outline"} size={18} color={chrome ? colors.onChrome : colors.text} />
      <Text style={[styles.groupsBtnLabel, chrome ? styles.groupsBtnLabelChrome : null]}>Group Cart</Text>
    </Pressable>
  );
}

export function HeaderAccountCart({
  onCart,
  onAccount,
  cartCount = 0,
  cartActive = false,
  accountActive = false,
  tone = "light",
}: {
  onCart?: () => void;
  onAccount?: () => void;
  cartCount?: number;
  cartActive?: boolean;
  accountActive?: boolean;
  tone?: "light" | "chrome";
}) {
  const chrome = tone === "chrome";
  const color = chrome ? colors.onChrome : colors.text;
  if (!onCart && !onAccount) return null;
  return (
    <View style={styles.headerAccountCart}>
      {onCart ? (
        <Pressable
          onPress={onCart}
          accessibilityRole="button"
          accessibilityLabel={cartCount > 0 ? `Cart, ${cartCount} items` : "Cart"}
          hitSlop={6}
          style={[
            styles.headerIconBtn,
            chrome ? styles.headerIconBtnChrome : styles.headerIconBtnLight,
            cartActive ? (chrome ? styles.headerIconBtnChromeActive : styles.headerIconBtnLightActive) : null,
          ]}
        >
          <Ionicons name={cartActive ? "cart" : "cart-outline"} size={20} color={color} />
          {cartCount > 0 ? (
            <View style={styles.headerCartBadge}>
              <Text style={styles.headerCartBadgeText}>{cartCount > 99 ? "99+" : String(cartCount)}</Text>
            </View>
          ) : null}
        </Pressable>
      ) : null}
      {onAccount ? (
        <Pressable
          onPress={onAccount}
          accessibilityRole="button"
          accessibilityLabel="Account"
          hitSlop={6}
          style={[
            styles.headerIconBtn,
            chrome ? styles.headerIconBtnChrome : styles.headerIconBtnLight,
            accountActive ? (chrome ? styles.headerIconBtnChromeActive : styles.headerIconBtnLightActive) : null,
          ]}
        >
          <Ionicons name={accountActive ? "person" : "person-outline"} size={20} color={color} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function TabBrandHeader({
  title,
  onHome,
  onCart,
  onAccount,
  cartCount = 0,
  cartActive = false,
  accountActive = false,
}: {
  title: string;
  onHome: () => void;
  onCart?: () => void;
  onAccount?: () => void;
  cartCount?: number;
  cartActive?: boolean;
  accountActive?: boolean;
}) {
  return (
    <View>
      <View style={styles.tabBrandHeader}>
        <HomeLogoLink onPress={onHome} inline />
        <Text style={styles.tabBrandTitle} numberOfLines={1}>
          {title}
        </Text>
        <HeaderAccountCart
          onCart={onCart}
          onAccount={onAccount}
          cartCount={cartCount}
          cartActive={cartActive}
          accountActive={accountActive}
        />
      </View>
    </View>
  );
}

export function AppTopBar({
  title,
  subtitle,
  onHome,
  onCart,
  onAccount,
  cartActive = false,
  accountActive = false,
  cartCount = 0,
}: {
  title: string;
  subtitle?: string;
  onHome?: () => void;
  onCart?: () => void;
  onAccount?: () => void;
  cartActive?: boolean;
  accountActive?: boolean;
  cartCount?: number;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.topBar, { paddingTop: spacing.sm + insets.top }]}>
      <View style={styles.topBarRow}>
        <Pressable
          onPress={onHome}
          disabled={!onHome}
          accessibilityRole="button"
          accessibilityLabel="InfiCart home"
          hitSlop={8}
          style={styles.topBarMark}
        >
          <Image source={CUSTOMER_BRAND_LOGO} style={styles.topBarMarkImage} contentFit="contain" />
        </Pressable>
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
        <HeaderAccountCart
          onCart={onCart}
          onAccount={onAccount}
          cartCount={cartCount}
          cartActive={cartActive}
          accountActive={accountActive}
          tone="chrome"
        />
      </View>
    </View>
  );
}

export function AuthHero() {
  return (
    <View style={styles.authHero}>
      <View style={styles.authLogo}>
        <Image source={CUSTOMER_BRAND_LOGO} style={styles.authLogoImage} contentFit="contain" />
      </View>
      <Image
        source={CUSTOMER_BRAND_WORDMARK}
        style={styles.authWordmark}
        contentFit="contain"
        accessibilityLabel={CUSTOMER_APP_NAME}
      />
      <Text style={styles.authTagline}>{CUSTOMER_APP_TAGLINE}</Text>
    </View>
  );
}

export type CatalogSearchMode = "products" | "stores";

export type SearchSuggestion = {
  id: string;
  label: string;
  subtitle?: string;
  kind: "product" | "store";
  storeId?: string;
};

export function CatalogSearchBar({
  mode,
  onModeChange,
  value,
  onChangeText,
  onSubmit,
  onScan,
  suggestions,
  onSelectSuggestion,
  autoFocus = false,
}: {
  mode: CatalogSearchMode;
  onModeChange: (mode: CatalogSearchMode) => void;
  value: string;
  onChangeText: (text: string) => void;
  onSubmit: () => void;
  onScan: () => void;
  suggestions?: SearchSuggestion[];
  onSelectSuggestion?: (item: SearchSuggestion) => void;
  autoFocus?: boolean;
}) {
  const [focused, setFocused] = useState(autoFocus);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (blurTimer.current) clearTimeout(blurTimer.current);
    };
  }, []);

  function keepSuggestionsOpen() {
    if (blurTimer.current) clearTimeout(blurTimer.current);
    blurTimer.current = null;
    setFocused(true);
  }

  const showSuggestions = focused && Boolean(suggestions && suggestions.length > 0);

  return (
    <View style={styles.searchWrap}>
      <View style={styles.searchModeRow}>
        <Pressable
          onPress={() => onModeChange("products")}
          style={[styles.searchModeChip, mode === "products" && styles.searchModeChipActive]}
        >
          <Text style={[styles.searchModeText, mode === "products" && styles.searchModeTextActive]}>Products</Text>
        </Pressable>
        <Pressable
          onPress={() => onModeChange("stores")}
          style={[styles.searchModeChip, mode === "stores" && styles.searchModeChipActive]}
        >
          <Text style={[styles.searchModeText, mode === "stores" && styles.searchModeTextActive]}>Stores</Text>
        </Pressable>
      </View>
      <View style={styles.searchInputRow}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={mode === "stores" ? "Store name or suburb" : "Search products"}
          placeholderTextColor={colors.muted}
          returnKeyType="search"
          onSubmitEditing={() => onSubmit()}
          style={styles.searchInput}
          autoFocus={autoFocus}
          onFocus={keepSuggestionsOpen}
          onBlur={() => {
            if (blurTimer.current) clearTimeout(blurTimer.current);
            blurTimer.current = setTimeout(() => setFocused(false), 180);
          }}
          // Keep the field focusable on web / PWA after navigation from Home.
          {...(Platform.OS === "web" ? ({ autoFocus } as object) : {})}
        />
        <Pressable
          onPress={() => {
            Keyboard.dismiss();
            onScan();
          }}
          accessibilityRole="button"
          accessibilityLabel="Scan barcode"
          style={({ pressed }) => [styles.scanBtn, pressed && styles.scanBtnPressed]}
        >
          <Ionicons name="scan-outline" size={22} color={colors.onPrimary} />
        </Pressable>
      </View>
      {showSuggestions ? (
        <View style={styles.suggestBox}>
          {suggestions!.map((item) => (
            <Pressable
              key={`${item.kind}-${item.id}`}
              onPressIn={keepSuggestionsOpen}
              onPress={() => onSelectSuggestion?.(item)}
              style={({ pressed }) => [styles.suggestRow, pressed && styles.suggestRowPressed]}
            >
              <Text style={styles.suggestLabel} numberOfLines={1}>
                {item.label}
              </Text>
              {item.subtitle ? (
                <Text style={styles.suggestSub} numberOfLines={1}>
                  {item.subtitle}
                </Text>
              ) : null}
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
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
    backgroundColor: colors.chrome,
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
  topBarMark: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  homeLogoLink: {
    alignSelf: "flex-start",
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  homeLogoInline: {
    alignSelf: "center",
    marginBottom: 0,
  },
  tabBrandHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 44,
  },
  tabBrandTitle: {
    flex: 1,
    color: colors.text,
    fontSize: 18,
    fontWeight: "700",
  },
  groupsBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 36,
    paddingHorizontal: 10,
    borderRadius: radii.pill,
  },
  groupsBtnLight: {
    backgroundColor: colors.bgMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  groupsBtnLightActive: {
    backgroundColor: colors.primaryDim,
    borderColor: colors.borderAccent,
  },
  groupsBtnChrome: {
    backgroundColor: "rgba(255,255,255,0.15)",
  },
  groupsBtnChromeActive: {
    backgroundColor: "rgba(245, 158, 11, 0.35)",
  },
  groupsBtnLabel: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "700",
  },
  groupsBtnLabelChrome: {
    color: colors.onChrome,
  },
  homeShortcutRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-start",
    gap: 8,
    paddingBottom: spacing.sm,
  },
  headerAccountCart: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  headerIconBtnLight: {
    backgroundColor: colors.bgMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  headerIconBtnLightActive: {
    backgroundColor: colors.primaryDim,
    borderColor: colors.borderAccent,
  },
  headerIconBtnChrome: {
    backgroundColor: "rgba(255,255,255,0.15)",
  },
  headerIconBtnChromeActive: {
    backgroundColor: "rgba(245, 158, 11, 0.35)",
  },
  headerCartBadge: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    backgroundColor: colors.deal,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCartBadgeText: {
    color: "#fff",
    fontSize: 9,
    fontWeight: "700",
  },
  chromeShortcutRow: {
    marginTop: spacing.sm,
    paddingBottom: 0,
  },
  homeShortcut: {
    flex: 1,
    minHeight: 36,
    borderRadius: radii.pill,
    backgroundColor: colors.bgMuted,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 6,
  },
  homeShortcutChrome: {
    backgroundColor: "rgba(255,255,255,0.15)",
    borderColor: "rgba(255,255,255,0.18)",
  },
  homeShortcutLabel: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "700",
  },
  homeShortcutLabelChrome: {
    color: colors.onChrome,
  },
  topBarMarkImage: {
    width: 36,
    height: 36,
  },
  topBarTitles: {
    flex: 1,
    gap: 2,
  },
  topBarTitle: {
    color: colors.onChrome,
    fontSize: 18,
    fontWeight: "700",
  },
  topBarSubtitle: {
    color: "rgba(255,255,255,0.8)",
    fontSize: 12,
    lineHeight: 16,
  },
  topBarSpacer: {
    width: 64,
  },
  topBarActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  topBarCartBtn: {
    width: 40,
    height: 36,
    borderRadius: radii.pill,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  topBarCartBadge: {
    position: "absolute",
    top: -4,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.deal,
    alignItems: "center",
    justifyContent: "center",
  },
  topBarCartBadgeText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "700",
  },
  signOutBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: "rgba(255,255,255,0.15)",
  },
  signOutText: {
    color: colors.onChrome,
    fontSize: 12,
    fontWeight: "600",
  },
  authHero: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  authLogo: {
    width: 88,
    height: 88,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    ...shadows.card,
  },
  authLogoImage: {
    width: 80,
    height: 80,
  },
  authWordmark: {
    width: 220,
    height: 78,
  },
  authTagline: {
    fontSize: 14,
    color: colors.muted,
    textAlign: "center",
    maxWidth: 280,
    lineHeight: 20,
  },
  searchWrap: {
    gap: spacing.sm,
  },
  searchModeRow: {
    flexDirection: "row",
    gap: 8,
  },
  searchModeChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.bgMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchModeChipActive: {
    backgroundColor: colors.primaryDim,
    borderColor: colors.borderAccent,
  },
  searchModeText: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: "600",
  },
  searchModeTextActive: {
    color: colors.primaryMuted,
  },
  searchInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  searchInput: {
    flex: 1,
    backgroundColor: colors.bgInput,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontWeight: "400",
  },
  scanBtn: {
    backgroundColor: colors.primary,
    borderRadius: radii.sm,
    paddingHorizontal: 12,
    paddingVertical: 11,
    minWidth: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  scanBtnPressed: {
    opacity: 0.88,
  },
  suggestBox: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    backgroundColor: colors.bgMuted,
    overflow: "hidden",
  },
  suggestRow: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    gap: 2,
  },
  suggestRowPressed: {
    backgroundColor: colors.primaryDim,
  },
  suggestLabel: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
  suggestSub: {
    color: colors.muted,
    fontSize: 12,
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
    gap: spacing.lg,
  },
});
