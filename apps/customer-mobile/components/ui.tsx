import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import {formatAud } from "../lib/currency";
import { toCustomerProductName } from "../lib/displayName";
import { displayImageUrl } from "../lib/images";
import { formatDiscountPercent } from "../lib/format";
import { calculatePlatformFee } from "../lib/platformFee";
import {
  CUSTOMER_APP_NAME,
  CUSTOMER_APP_TAGLINE,
  CUSTOMER_BRAND_LOGO,
  CUSTOMER_BRAND_WORDMARK,
  LEGAL_PRIVACY_URL,
  LEGAL_TERMS_URL,
  SUPPORT_EMAIL,
} from "../lib/brand";
import { colors, radii, shadows, spacing, typography } from "../theme";
import { SkeletonBlock } from "./Skeleton";

/** Tinted page wash; auth adds soft amber orbs on top. */
export function AmbientBackground({ subtle }: { subtle?: boolean } = {}) {
  if (subtle) {
    return (
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bgSoft }]} pointerEvents="none" />
    );
  }
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bgSoft }]} pointerEvents="none">
      <View style={[styles.orb, styles.orbMint]} />
      <View style={[styles.orb, styles.orbLeaf]} />
    </View>
  );
}

export function BrandHeader({ subtitle }: { subtitle?: string }) {
  return (
    <View style={styles.hero}>
      <View style={styles.brandRow}>
        <View style={styles.brandMark}>
          <Image source={CUSTOMER_BRAND_LOGO} style={styles.brandMarkImage} contentFit="contain" />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Image
            source={CUSTOMER_BRAND_WORDMARK}
            style={styles.brandWordmark}
            contentFit="contain"
            accessibilityLabel={CUSTOMER_APP_NAME}
          />
          <Text style={styles.brandSub}>
            {subtitle ?? CUSTOMER_APP_TAGLINE}
          </Text>
        </View>
      </View>
    </View>
  );
}

export function HelpSupport() {
  return (
    <Card>
      <Text style={typography.label}>Help</Text>
      <SectionTitle>Need help?</SectionTitle>
      <Text style={typography.body}>
        Questions about deals, your account, or pickup visits? Contact our support team.
      </Text>
      <PrimaryButton label={`Email ${SUPPORT_EMAIL}`} onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16, marginTop: 12, justifyContent: "center" }}>
        <Pressable
          onPress={() => void Linking.openURL(LEGAL_PRIVACY_URL)}
          accessibilityRole="link"
          accessibilityLabel="Privacy Policy"
        >
          <Text style={{ ...typography.body, color: colors.primary, fontWeight: "600" }}>Privacy Policy</Text>
        </Pressable>
        <Pressable
          onPress={() => void Linking.openURL(LEGAL_TERMS_URL)}
          accessibilityRole="link"
          accessibilityLabel="Terms of Use"
        >
          <Text style={{ ...typography.body, color: colors.primary, fontWeight: "600" }}>Terms of Use</Text>
        </Pressable>
      </View>
    </Card>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ children }: { children: string }) {
  return <Text style={typography.section}>{children}</Text>;
}

export function PremiumInput(props: TextInputProps) {
  return (
    <TextInput
      placeholderTextColor={colors.muted}
      {...props}
      style={[styles.input, props.style]}
    />
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.btnPrimary,
        pressed && styles.btnPressed,
        disabled && styles.btnDisabled,
      ]}
    >
      <Text style={styles.btnPrimaryText}>{label}</Text>
    </Pressable>
  );
}

export function SecondaryButton({
  label,
  onPress,
  compact,
  disabled,
  active,
}: {
  label: string;
  onPress: () => void;
  compact?: boolean;
  disabled?: boolean;
  active?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.btnSecondary,
        compact && styles.btnCompact,
        active && styles.btnSecondaryActive,
        pressed && styles.btnSecondaryPressed,
        disabled && styles.btnDisabled,
      ]}
    >
      <Text style={[styles.btnSecondaryText, active && styles.btnSecondaryTextActive]}>{label}</Text>
    </Pressable>
  );
}

export function ButtonRow({ children }: { children: React.ReactNode }) {
  return <View style={styles.buttonRow}>{children}</View>;
}

export type StatusTone = "notice" | "success" | "warning" | "error" | "info";

export function ErrorDialog({ message, onClose }: { message: string | null; onClose: () => void }) {
  return (
    <Modal visible={Boolean(message)} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.errorBackdrop} onPress={onClose}>
        <Pressable style={styles.errorCard} onPress={() => undefined}>
          <Text style={styles.errorTitle}>Please check this</Text>
          <Text style={styles.errorBody}>{message}</Text>
          <Pressable onPress={onClose} style={styles.errorOk} accessibilityRole="button">
            <Text style={styles.errorOkText}>OK</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function StatusBanner({ type, message }: { type: StatusTone; message: string }) {
  const tone = type === "notice" ? "success" : type;
  return (
    <View style={[styles.banner, styles[`banner_${tone}` as keyof typeof styles] as object]}>
      <Text style={[styles.bannerText, styles[`text_${tone}` as keyof typeof styles] as object]}>
        {message}
      </Text>
    </View>
  );
}

/** Full-screen / boot loading: pulsing cart logo + wordmark. */
export function BrandLoading({ message }: { message?: string } = {}) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.62, 1] });
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] });

  return (
    <View style={styles.brandLoading} accessibilityRole="progressbar" accessibilityLabel={message ?? "Loading"}>
      <Animated.View style={{ opacity, transform: [{ scale }] }}>
        <Image source={CUSTOMER_BRAND_LOGO} style={styles.brandLoadingLogo} contentFit="contain" />
      </Animated.View>
      <Animated.View style={{ opacity }}>
        <Image
          source={CUSTOMER_BRAND_WORDMARK}
          style={styles.brandLoadingWordmark}
          contentFit="contain"
          accessibilityLabel={CUSTOMER_APP_NAME}
        />
      </Animated.View>
      <Text style={styles.brandLoadingMsg}>{CUSTOMER_APP_TAGLINE}</Text>
      {message ? <Text style={styles.brandLoadingMsg}>{message}</Text> : null}
    </View>
  );
}

/** Compact inline loader — small pulsing logo instead of a generic spinner. */
export function LoadingSpinner() {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] });
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] });

  return (
    <Animated.View
      style={{ opacity, transform: [{ scale }] }}
      accessibilityRole="progressbar"
      accessibilityLabel="Loading"
    >
      <Image source={CUSTOMER_BRAND_LOGO} style={styles.loadingSpinnerLogo} contentFit="contain" />
    </Animated.View>
  );
}

export function EmptyState({
  title,
  message,
  hint,
  actionLabel,
  onAction,
}: {
  title?: string;
  /** @deprecated Prefer `hint` — kept for call-site compatibility */
  message?: string;
  hint?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const body = hint ?? message;
  return (
    <View style={styles.emptyState}>
      {title ? <Text style={styles.emptyTitle}>{title}</Text> : null}
      {body ? <Text style={typography.body}>{body}</Text> : null}
      {actionLabel && onAction ? (
        <View style={{ marginTop: spacing.sm }}>
          <SecondaryButton label={actionLabel} onPress={onAction} />
        </View>
      ) : null}
    </View>
  );
}

export function LoadMoreButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return <SecondaryButton label={label} onPress={onPress} disabled={disabled} />;
}

export function PaginationBar({
  page,
  hasMore,
  loading,
  onPrev,
  onNext,
}: {
  page: number;
  hasMore: boolean;
  loading?: boolean;
  onPrev: () => void;
  onNext: () => void;
}) {
  return (
    <View style={styles.pager}>
      <Pressable
        onPress={onPrev}
        disabled={loading || page <= 1}
        style={({ pressed }) => [
          styles.pagerBtn,
          (loading || page <= 1) && styles.pagerBtnDisabled,
          pressed && page > 1 && !loading && { opacity: 0.85 },
        ]}
      >
        <Text style={styles.pagerBtnText}>Prev</Text>
      </Pressable>
      <Text style={styles.pagerLabel}>Page {page}</Text>
      <Pressable
        onPress={onNext}
        disabled={loading || !hasMore}
        style={({ pressed }) => [
          styles.pagerBtn,
          (loading || !hasMore) && styles.pagerBtnDisabled,
          pressed && hasMore && !loading && { opacity: 0.85 },
        ]}
      >
        <Text style={styles.pagerBtnText}>Next</Text>
      </Pressable>
    </View>
  );
}

export function ProductImage({
  uri,
  size = 72,
  fill = false,
  priority = "normal",
  category,
  label,
}: {
  uri?: string;
  size?: number;
  /** Stretch to the parent (shop cards). */
  fill?: boolean;
  priority?: "low" | "normal" | "high";
  category?: string;
  label?: string;
}) {
  const preferred = displayImageUrl(uri, size >= 180 ? "detail" : "card");
  const [src, setSrc] = useState(preferred);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setSrc(preferred);
    setFailed(false);
  }, [preferred]);

  const frame = fill
    ? { width: "100%" as const, height: "100%" as const }
    : { width: size, height: size };

  if (!uri || failed) {
    return (
      <View
        style={{
          ...frame,
          borderRadius: radii.sm,
          backgroundColor: colors.bgMuted,
          borderWidth: fill ? 0 : 1,
          borderColor: colors.border,
          alignItems: "center",
          justifyContent: "center",
          padding: 8,
          gap: 4,
        }}
        accessibilityLabel={label || category || "Product image placeholder"}
      >
        <Image
          source={CUSTOMER_BRAND_LOGO}
          style={{ width: Math.min(48, (fill ? 96 : size) * 0.45), height: Math.min(48, (fill ? 96 : size) * 0.45), opacity: 0.85 }}
          contentFit="contain"
        />
        {category ? (
          <Text
            numberOfLines={2}
            style={{
              fontSize: Math.max(10, Math.round((fill ? 96 : size) * 0.08)),
              fontWeight: "600",
              color: colors.muted,
              textAlign: "center",
            }}
          >
            {category}
          </Text>
        ) : null}
      </View>
    );
  }
  return (
    <View style={{ ...frame, borderRadius: radii.sm, overflow: "hidden", backgroundColor: colors.bgMuted }}>
      <Image
        source={{ uri: src }}
        style={{ width: "100%", height: "100%", borderRadius: radii.sm }}
        contentFit="cover"
        priority={priority}
        cachePolicy="memory-disk"
        recyclingKey={src}
        transition={0}
        onError={() => {
          if (uri && src !== uri) setSrc(uri);
          else setFailed(true);
        }}
      />
    </View>
  );
}

export function ProductCodeRow({ barcode: _barcode, sku: _sku }: { barcode?: string; sku?: string }) {
  // EAN / SKU are not shown in the customer app.
  return null;
}

export function CartQtyControls({
  quantity,
  maxQuantity,
  onIncrease,
  onDecrease,
  onRemove,
}: {
  quantity: number;
  maxQuantity?: number;
  onIncrease: () => void;
  onDecrease: () => void;
  onRemove: () => void;
}) {
  const atMax = maxQuantity != null && quantity >= maxQuantity;
  return (
    <ButtonRow>
      <SecondaryButton label="−" onPress={onDecrease} compact />
      <Text style={styles.qtyLabel}>{quantity}</Text>
      <SecondaryButton label="+" onPress={onIncrease} compact disabled={atMax} />
      <SecondaryButton label="Remove" onPress={onRemove} compact />
    </ButtonRow>
  );
}

/** Soften ALL-CAPS / POS abbreviations for shop cards. */
function toShopTitle(name: string) {
  return toCustomerProductName(name);
}

export function OfferCard({
  name,
  storeName,
  discountPercent,
  originalPrice,
  discountedPrice,
  quantity,
  expiryLabel,
  isDamaged,
  barcode,
  sku,
  imageUrl,
  imagePriority = "normal",
  cartQty = 0,
  watching,
  compact,
  onDetails,
  onAddCart,
  onIncrease,
  onDecrease,
  onRemove,
  onNotifyMe,
}: {
  name: string;
  storeName: string;
  discountPercent: number;
  originalPrice: number;
  discountedPrice: number;
  quantity: number;
  expiryLabel?: string | null;
  isDamaged: boolean;
  barcode?: string;
  sku?: string;
  imageUrl?: string;
  imagePriority?: "low" | "normal" | "high";
  cartQty?: number;
  watching?: boolean;
  /** Vertical commerce card (Blinkit / Swiggy style) */
  compact?: boolean;
  onDetails: () => void;
  onAddCart: () => void;
  onIncrease?: () => void;
  onDecrease?: () => void;
  onRemove?: () => void;
  onNotifyMe?: () => void;
}) {
  const outOfStock = quantity <= 0;
  const roundedOff = formatDiscountPercent(discountPercent);
  const hasDeal = roundedOff >= 1;
  const inCart = cartQty > 0;
  const price = hasDeal ? discountedPrice : originalPrice;
  const displayName = toShopTitle(name);

  if (compact) {
    return (
      <Pressable
        onPress={onDetails}
        style={({ pressed }) => [styles.shopCard, outOfStock && styles.offerCardOos, pressed && { opacity: 0.92 }]}
      >
        <View style={styles.shopImageWrap}>
          {imageUrl ? (
            <ProductImage uri={imageUrl} fill priority={imagePriority} />
          ) : (
            <View style={[styles.shopImage, styles.shopImagePlaceholder]}>
              <Image
                source={CUSTOMER_BRAND_LOGO}
                style={{ width: 40, height: 40, opacity: 0.75 }}
                contentFit="contain"
              />
            </View>
          )}
          {hasDeal && !outOfStock ? (
            <View style={styles.shopBadge}>
              <Text style={styles.shopBadgeText}>{roundedOff}% OFF</Text>
            </View>
          ) : null}
          {isDamaged ? (
            <View style={[styles.shopBadge, styles.shopBadgeClearance]}>
              <Text style={styles.shopBadgeClearanceText}>Imperfect</Text>
            </View>
          ) : null}
          {!outOfStock ? (
            <View style={styles.shopAddWrap}>
              {inCart && onIncrease && onDecrease ? (
                <View style={styles.shopQty}>
                  <Pressable onPress={onDecrease} hitSlop={8} style={styles.shopQtyBtn}>
                    <Text style={styles.shopQtyBtnText}>−</Text>
                  </Pressable>
                  <Text style={styles.shopQtyVal}>{cartQty}</Text>
                  <Pressable onPress={onIncrease} hitSlop={8} style={styles.shopQtyBtn}>
                    <Text style={styles.shopQtyBtnText}>+</Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable
                  onPress={(e) => {
                    e?.stopPropagation?.();
                    onAddCart();
                  }}
                  style={styles.shopAddBtn}
                >
                  <Text style={styles.shopAddBtnText}>ADD</Text>
                </Pressable>
              )}
            </View>
          ) : onNotifyMe ? (
            <Pressable onPress={onNotifyMe} style={[styles.shopAddBtn, styles.shopNotifyBtn]}>
              <Text style={styles.shopNotifyText}>{watching ? "ON" : "Notify"}</Text>
            </Pressable>
          ) : null}
        </View>
        <View style={styles.shopBody}>
          <Text style={styles.shopName} numberOfLines={2}>
            {displayName}
          </Text>
          <Text style={styles.shopMeta} numberOfLines={1}>
            {toShopTitle(storeName)}
            {outOfStock ? " · Out of stock" : ""}
          </Text>
          <View style={styles.shopPriceRow}>
            <Text style={styles.shopPrice}>{formatAud(price)}</Text>
            {hasDeal && !outOfStock ? <Text style={styles.shopWas}>{formatAud(originalPrice)}</Text> : null}
          </View>
        </View>
      </Pressable>
    );
  }

  return (
    <View style={[styles.offerCard, outOfStock && styles.offerCardOos]}>
      <View style={styles.offerHeaderRow}>
        <ProductImage uri={imageUrl} size={96} priority={imagePriority} />
        <View style={{ flex: 1, gap: 6 }}>
          <View style={styles.offerTop}>
            {outOfStock ? (
              <View style={styles.oosPill}>
                <Text style={styles.oosPillText}>Out of stock</Text>
              </View>
            ) : hasDeal ? (
              <View style={styles.discountPill}>
                <Text style={styles.discountPillText}>{roundedOff}% OFF</Text>
              </View>
            ) : null}
            {isDamaged ? (
              <View style={styles.damagedPill}>
                <Text style={styles.damagedPillText}>Imperfect Sale</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.offerName} numberOfLines={2}>
            {displayName}
          </Text>
          <Text style={styles.offerStore}>{toShopTitle(storeName)}</Text>
        </View>
      </View>
      <Text style={styles.offerUnified}>
        <Text style={styles.offerUnifiedPrice}>{formatAud(price)}</Text>
        {hasDeal && !outOfStock ? <Text style={styles.priceWas}> {formatAud(originalPrice)}</Text> : null}
        {outOfStock ? " · currently unavailable" : ` · ${quantity} left`}
      </Text>
      <ButtonRow>
        <PrimaryButton label="View" onPress={onDetails} />
        {outOfStock ? (
          <SecondaryButton
            label={watching ? "Watching" : "Notify me"}
            onPress={() => onNotifyMe?.()}
            compact
            active={watching}
          />
        ) : inCart ? null : (
          <SecondaryButton label="+ Cart" onPress={onAddCart} compact />
        )}
      </ButtonRow>
      {!outOfStock && inCart && onIncrease && onDecrease && onRemove ? (
        <CartQtyControls
          quantity={cartQty}
          maxQuantity={quantity}
          onIncrease={onIncrease}
          onDecrease={onDecrease}
          onRemove={onRemove}
        />
      ) : null}
    </View>
  );
}

export function CategoryChip({
  label,
  count,
  active,
  onPress,
}: {
  label: string;
  count?: number;
  active?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.categoryChip, active && styles.categoryChipActive]}>
      <Text style={[styles.categoryChipText, active && styles.categoryChipTextActive]} numberOfLines={1}>
        {label}
        {count != null ? ` (${count})` : ""}
      </Text>
    </Pressable>
  );
}

export function BottomNav({
  active,
  cartCount = 0,
  onHome,
  onDeals,
  onList,
  onOrders,
  onAccount,
}: {
  active: "home" | "deals" | "list" | "orders" | "account";
  cartCount?: number;
  onHome: () => void;
  onDeals: () => void;
  onList: () => void;
  onOrders: () => void;
  onAccount: () => void;
}) {
  const items = [
    { key: "home" as const, label: "Home", icon: "home-outline" as const, iconActive: "home" as const, onPress: onHome },
    { key: "deals" as const, label: "Deals", icon: "pricetag-outline" as const, iconActive: "pricetag" as const, onPress: onDeals },
    { key: "list" as const, label: "Cart", icon: "cart-outline" as const, iconActive: "cart" as const, onPress: onList },
    { key: "orders" as const, label: "Orders", icon: "receipt-outline" as const, iconActive: "receipt" as const, onPress: onOrders },
    { key: "account" as const, label: "Account", icon: "person-outline" as const, iconActive: "person" as const, onPress: onAccount },
  ];

  return (
    <View style={styles.bottomNav}>
      {items.map((item) => {
        const isActive = active === item.key;
        const showBadge = item.key === "list" && cartCount > 0;
        return (
          <Pressable
            key={item.key}
            onPress={item.onPress}
            style={styles.navItem}
            accessibilityRole="button"
            accessibilityLabel={showBadge ? `${item.label}, ${cartCount} items` : item.label}
          >
            <View style={[styles.navPill, isActive && styles.navPillActive]}>
              <View>
                <Ionicons
                  name={isActive ? item.iconActive : item.icon}
                  size={20}
                  color={isActive ? colors.primary : colors.muted}
                />
                {showBadge ? (
                  <View style={styles.navBadge}>
                    <Text style={styles.navBadgeText}>{cartCount > 99 ? "99+" : String(cartCount)}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.navLabel, isActive && styles.navLabelActive]}>{item.label}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function JsonPanel({ data }: { data: unknown }) {
  return (
    <View style={styles.jsonPanel}>
      <Text style={styles.jsonText}>{data ? JSON.stringify(data, null, 2) : "Nothing loaded yet."}</Text>
    </View>
  );
}

export function CartSummary({
  subtotal,
  deliveryFee,
  platformFee,
  fulfillmentLabel,
  itemCount,
  paymentLabel,
  addressSummary,
}: {
  subtotal: number;
  deliveryFee: number;
  /** When omitted, fee is estimated from tiered service fee (same as server). */
  platformFee?: number;
  fulfillmentLabel?: string;
  itemCount: number;
  paymentLabel?: string;
  addressSummary?: string;
}) {
  const fee =
    platformFee != null && platformFee >= 0
      ? platformFee
      : calculatePlatformFee(Math.max(0, subtotal) + Math.max(0, deliveryFee));
  const total = Math.max(0, subtotal) + Math.max(0, deliveryFee) + Math.max(0, fee);
  return (
    <View style={styles.cartSummary}>
      <Text style={styles.cartSummaryTitle}>Order summary</Text>
      {fulfillmentLabel ? (
        <View style={styles.cartSummaryRow}>
          <Text style={typography.body}>Fulfillment</Text>
          <Text style={typography.body}>{fulfillmentLabel}</Text>
        </View>
      ) : null}
      {paymentLabel ? (
        <View style={styles.cartSummaryRow}>
          <Text style={typography.body}>Payment</Text>
          <Text style={typography.body}>{paymentLabel}</Text>
        </View>
      ) : null}
      {addressSummary ? (
        <View style={{ marginBottom: 8 }}>
          <Text style={typography.body}>Deliver to</Text>
          <Text style={{ ...typography.body, color: colors.muted, marginTop: 2 }}>{addressSummary}</Text>
        </View>
      ) : null}
      <View style={styles.cartSummaryRow}>
        <Text style={typography.body}>
          Subtotal ({itemCount} item{itemCount === 1 ? "" : "s"})
        </Text>
        <Text style={typography.body}>{formatAud(subtotal)}</Text>
      </View>
      <View style={styles.cartSummaryRow}>
        <Text style={typography.body}>
          {fulfillmentLabel && fulfillmentLabel !== "Collect in store" ? "Delivery fee" : "Delivery"}
        </Text>
        <Text style={typography.body}>{deliveryFee > 0 ? formatAud(deliveryFee) : "Free"}</Text>
      </View>
      <View style={styles.cartSummaryRow}>
        <Text style={typography.body}>Service fee</Text>
        <Text style={typography.body}>{formatAud(fee)}</Text>
      </View>
      <View style={[styles.cartSummaryRow, styles.cartSummaryTotalRow]}>
        <Text style={styles.cartSummaryTotalLabel}>Total</Text>
        <Text style={styles.cartSummaryTotalValue}>{formatAud(total)}</Text>
      </View>
    </View>
  );
}

export function CartItemRow({
  name,
  barcode: _barcode,
  sku: _sku,
  unitPrice,
  discountedUnitPrice,
  quantity,
  imageUrl,
  onIncrease,
  onDecrease,
  onRemove,
}: {
  name: string;
  barcode?: string;
  sku?: string;
  unitPrice: number;
  discountedUnitPrice?: number;
  quantity: number;
  imageUrl?: string;
  onIncrease: () => void;
  onDecrease: () => void;
  onRemove: () => void;
}) {
  const price = discountedUnitPrice && discountedUnitPrice > 0 ? discountedUnitPrice : unitPrice;
  return (
    <View style={styles.lineItem}>
      <View style={styles.lineItemTop}>
        <ProductImage uri={imageUrl} size={56} />
        <View style={{ flex: 1 }}>
          <Text style={styles.lineItemName}>{toCustomerProductName(name)}</Text>
          <Text style={styles.lineItemPrice}>
            {formatAud(price)} × {quantity} = {formatAud(price * quantity)}
          </Text>
        </View>
      </View>
      <ButtonRow>
        <SecondaryButton label="−" onPress={onDecrease} compact />
        <Text style={styles.qtyLabel}>{quantity}</Text>
        <SecondaryButton label="+" onPress={onIncrease} compact />
        <SecondaryButton label="Remove" onPress={onRemove} compact />
      </ButtonRow>
    </View>
  );
}

export function VisitCard({
  storeName,
  when,
  status,
  items,
  onPress,
}: {
  storeName: string;
  when: string;
  status: string;
  items: { productName: string; quantity: number }[];
  onPress?: () => void;
}) {
  const body = (
    <>
      <Text style={styles.lineItemName}>{storeName}</Text>
      <Text style={typography.caption}>{when}</Text>
      <Text style={styles.statusPill}>{status}</Text>
      {items.map((item, i) => (
        <Text key={`${item.productName}-${i}`} style={typography.body}>
          • {toCustomerProductName(item.productName)} × {item.quantity}
        </Text>
      ))}
    </>
  );
  if (!onPress) return <View style={styles.lineItem}>{body}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.lineItem, pressed && { opacity: 0.85 }]}>
      {body}
    </Pressable>
  );
}

export function StoreCard({
  name,
  city,
  address,
  distanceKm,
  openStatus,
  todayHours,
  onPress,
  onBrowse,
}: {
  name: string;
  city?: string;
  address?: string;
  distanceKm?: number;
  openStatus?: string;
  todayHours?: string;
  onPress?: () => void;
  onBrowse?: () => void;
}) {
  const open = openStatus === "Open";
  const closed = openStatus === "Closed";
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={styles.lineItem}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8, alignItems: "flex-start" }}>
        <Text style={[styles.lineItemName, { flex: 1 }]}>{name}</Text>
        {openStatus ? (
          <Text style={[typography.caption, { color: open ? "#15803D" : closed ? colors.error : colors.muted, fontWeight: "700" }]}>
            {openStatus}
          </Text>
        ) : null}
      </View>
      <Text style={typography.caption}>
        {[address, city].filter(Boolean).join(", ") || "Address not listed"}
      </Text>
      {todayHours ? <Text style={typography.caption}>Today: {todayHours}</Text> : null}
      {distanceKm != null ? (
        <Text style={typography.caption}>{distanceKm.toFixed(1)} km away</Text>
      ) : null}
      {onBrowse ? <SecondaryButton label="Search this area" onPress={onBrowse} compact /> : null}
      {onPress ? <Text style={[typography.caption, { marginTop: 4 }]}>View details →</Text> : null}
    </Pressable>
  );
}

export function AiResponseCard({
  reply,
  nutritionNote,
  offers,
  onOpenProduct,
}: {
  reply: string;
  nutritionNote?: string;
  offers: {
    productId: string;
    storeId?: string;
    productName: string;
    storeName: string;
    discountedPrice: number;
    discountPercent: number;
  }[];
  onOpenProduct: (productId: string, storeId?: string) => void;
}) {
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={typography.body}>{reply}</Text>
      {nutritionNote ? (
        <View style={styles.nutritionBox}>
          <Text style={typography.label}>Nutrition</Text>
          <Text style={typography.body}>{nutritionNote}</Text>
        </View>
      ) : null}
      {offers.length > 0 ? (
        <>
          <Text style={typography.label}>Suggested products</Text>
          {offers.map((offer) => (
            <Pressable
              key={`${offer.productId}-${offer.storeId ?? ""}`}
              onPress={() => onOpenProduct(offer.productId, offer.storeId)}
              style={styles.aiOffer}
            >
              <Text style={styles.lineItemName}>{offer.productName}</Text>
              <Text style={typography.caption}>
                {offer.storeName}
                {offer.discountPercent > 0 ? ` · ${formatDiscountPercent(offer.discountPercent)}% off` : ""} · {formatAud(offer.discountedPrice)}
              </Text>
            </Pressable>
          ))}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  orb: {
    position: "absolute",
    borderRadius: 999,
    opacity: 0.2,
  },
  orbMint: {
    width: 280,
    height: 280,
    top: -100,
    right: -80,
    backgroundColor: colors.primaryBright,
    opacity: 0.28,
  },
  orbLeaf: {
    width: 200,
    height: 200,
    bottom: 60,
    left: -60,
    backgroundColor: colors.chrome,
    opacity: 0.12,
  },
  hero: {
    backgroundColor: colors.bgElevated,
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  brandMark: {
    width: 48,
    height: 48,
    borderRadius: radii.md,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  brandMarkImage: {
    width: 44,
    height: 44,
  },
  brandWordmark: {
    width: 150,
    height: 54,
  },
  brandLoading: {
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  brandLoadingLogo: {
    width: 96,
    height: 96,
  },
  brandLoadingWordmark: {
    width: 180,
    height: 64,
  },
  brandLoadingMsg: {
    ...typography.caption,
    marginTop: spacing.xs,
    color: colors.muted,
  },
  loadingSpinnerLogo: {
    width: 28,
    height: 28,
  },
  brandSub: {
    marginTop: 4,
    fontSize: 13,
    color: colors.muted,
    lineHeight: 18,
  },
  card: {
    backgroundColor: colors.bgElevated,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.card,
  },
  input: {
    backgroundColor: colors.bgInput,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
  },
  btnPrimary: {
    backgroundColor: colors.primary,
    borderRadius: radii.sm,
    paddingVertical: 12,
    paddingHorizontal: 16,
    minWidth: 88,
    flexGrow: 1,
    alignItems: "center",
    alignSelf: "stretch",
  },
  btnPrimaryText: {
    color: colors.onPrimary,
    fontWeight: "700",
    fontSize: 14,
  },
  btnSecondary: {
    backgroundColor: colors.bgMuted,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 11,
    paddingHorizontal: 14,
    minWidth: 72,
    alignItems: "center",
  },
  btnSecondaryText: {
    color: colors.textSoft,
    fontWeight: "600",
    fontSize: 14,
  },
  btnCompact: {
    minWidth: 48,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  btnPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }],
  },
  btnSecondaryPressed: {
    backgroundColor: colors.primaryDim,
    borderColor: colors.borderAccent,
  },
  btnSecondaryActive: {
    backgroundColor: colors.primaryDimStrong,
    borderColor: colors.borderAccent,
  },
  btnSecondaryTextActive: {
    color: colors.primaryMuted,
  },
  btnDisabled: {
    opacity: 0.5,
  },
  buttonRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  pager: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    marginTop: spacing.md,
    paddingVertical: spacing.sm,
  },
  pagerBtn: {
    backgroundColor: colors.bgMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minWidth: 72,
    alignItems: "center",
  },
  pagerBtnDisabled: {
    opacity: 0.4,
  },
  pagerBtnText: {
    color: colors.text,
    fontWeight: "700",
    fontSize: 13,
  },
  pagerLabel: {
    color: colors.textSoft,
    fontWeight: "700",
    fontSize: 14,
    minWidth: 72,
    textAlign: "center",
  },
  errorBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  errorCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 20,
    gap: 12,
  },
  errorTitle: {
    ...typography.section,
    color: colors.text,
  },
  errorBody: {
    ...typography.body,
    color: colors.text,
  },
  errorOk: {
    alignSelf: "flex-end",
    backgroundColor: colors.primary,
    borderRadius: radii.pill,
    paddingVertical: 10,
    paddingHorizontal: 22,
  },
  errorOkText: {
    color: colors.onPrimary,
    fontWeight: "700",
    fontSize: 15,
  },
  banner: {
    borderRadius: radii.sm,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
  },
  banner_success: {
    backgroundColor: colors.successDim,
    borderColor: "rgba(21, 128, 61, 0.28)",
  },
  banner_warning: {
    backgroundColor: colors.warningDim,
    borderColor: "rgba(180, 83, 9, 0.28)",
  },
  banner_error: {
    backgroundColor: colors.errorDim,
    borderColor: "rgba(220, 38, 38, 0.28)",
  },
  banner_info: {
    backgroundColor: colors.infoDim,
    borderColor: "rgba(3, 105, 161, 0.28)",
  },
  bannerText: { fontSize: 13, lineHeight: 18 },
  text_success: { color: colors.success },
  text_warning: { color: colors.warning },
  text_error: { color: colors.error },
  text_info: { color: colors.info },
  offerCard: {
    backgroundColor: colors.bgElevated,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
    marginTop: spacing.sm,
    ...shadows.card,
  },
  offerCardOos: {
    opacity: 0.78,
    borderColor: "rgba(220, 38, 38, 0.25)",
  },
  offerHeaderRow: {
    flexDirection: "row",
    gap: spacing.md,
    alignItems: "flex-start",
  },
  offerStore: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: "500",
  },
  codeRow: {
    color: colors.muted,
    fontSize: 11,
    fontFamily: "monospace",
  },
  emptyState: {
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.sm,
    alignItems: "flex-start",
    gap: spacing.xs,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.text,
  },
  lineItem: {
    backgroundColor: colors.bgElevated,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
    marginTop: spacing.sm,
    ...shadows.card,
  },
  lineItemTop: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  lineItemName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "600",
  },
  lineItemPrice: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: "600",
    marginTop: 4,
  },
  qtyLabel: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
    alignSelf: "center",
    minWidth: 28,
    textAlign: "center",
  },
  statusPill: {
    alignSelf: "flex-start",
    color: colors.primaryMuted,
    fontSize: 12,
    fontWeight: "700",
    backgroundColor: colors.primaryDim,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    overflow: "hidden",
  },
  nutritionBox: {
    backgroundColor: colors.tealDim,
    borderRadius: radii.sm,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderAccent,
    gap: 4,
  },
  aiOffer: {
    backgroundColor: colors.bgSoft,
    borderRadius: radii.sm,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  offerTop: {
    flexDirection: "row",
    gap: spacing.sm,
    flexWrap: "wrap",
  },
  discountPill: {
    backgroundColor: colors.dealDim,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: colors.dealBorder,
  },
  discountPillText: {
    color: colors.deal,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  damagedPill: {
    backgroundColor: colors.clearanceDim,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: colors.clearanceBorder,
  },
  damagedPillText: {
    color: colors.clearance,
    fontSize: 11,
    fontWeight: "700",
  },
  oosPill: {
    backgroundColor: colors.errorDim,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: "rgba(220, 38, 38, 0.3)",
  },
  oosPillText: {
    color: colors.error,
    fontSize: 11,
    fontWeight: "700",
  },
  categoryChip: {
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSurface,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
    marginBottom: 8,
  },
  categoryChipActive: {
    borderColor: colors.borderAccent,
    backgroundColor: colors.primaryDim,
  },
  categoryChipText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  categoryChipTextActive: {
    color: colors.primaryMuted,
  },
  offerName: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "700",
    lineHeight: 22,
  },
  offerUnified: {
    color: colors.textSoft,
    fontSize: 14,
    lineHeight: 20,
  },
  offerUnifiedPrice: {
    color: colors.deal,
    fontSize: 18,
    fontWeight: "700",
  },
  priceWas: {
    color: colors.muted,
    fontSize: 13,
    textDecorationLine: "line-through",
  },
  shopCard: {
    backgroundColor: colors.bgElevated,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    padding: 0,
    ...shadows.card,
  },
  shopImageWrap: {
    width: "100%",
    aspectRatio: 1,
    overflow: "hidden",
    backgroundColor: colors.bgSoft,
    position: "relative",
  },
  shopImage: {
    width: "100%",
    height: "100%",
  },
  shopImagePlaceholder: {
    backgroundColor: colors.bgMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  shopBody: {
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 3,
  },
  shopBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    backgroundColor: colors.deal,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  shopBadgeText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "800",
  },
  shopBadgeClearance: {
    left: undefined,
    right: 8,
    backgroundColor: colors.clearance,
  },
  shopBadgeClearanceText: {
    color: "#fff",
    fontSize: 9,
    fontWeight: "700",
  },
  shopAddWrap: {
    position: "absolute",
    right: 8,
    bottom: 8,
  },
  shopAddBtn: {
    backgroundColor: colors.primary,
    borderWidth: 0,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    minWidth: 54,
    alignItems: "center",
    ...shadows.card,
  },
  shopAddBtnText: {
    color: colors.onPrimary,
    fontWeight: "800",
    fontSize: 12,
    letterSpacing: 0.5,
  },
  shopNotifyBtn: {
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
    minWidth: 54,
  },
  shopNotifyText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.textSoft,
  },
  shopQty: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: 8,
    overflow: "hidden",
  },
  shopQtyBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  shopQtyBtnText: {
    color: colors.onPrimary,
    fontWeight: "800",
    fontSize: 14,
  },
  shopQtyVal: {
    color: colors.onPrimary,
    fontWeight: "800",
    fontSize: 12,
    minWidth: 16,
    textAlign: "center",
  },
  shopName: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 17,
    minHeight: 34,
  },
  shopMeta: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 14,
  },
  shopPriceRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
    marginTop: 2,
  },
  shopPrice: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "800",
  },
  shopWas: {
    color: colors.muted,
    fontSize: 11,
    textDecorationLine: "line-through",
  },
  bottomNav: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 50,
    elevation: 50,
    flexDirection: "row",
    backgroundColor: colors.bgElevated,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 6,
    paddingBottom: 10,
    paddingHorizontal: 4,
    justifyContent: "space-between",
    ...shadows.nav,
  },
  navItem: {
    flex: 1,
    alignItems: "center",
  },
  navPill: {
    width: "100%",
    alignItems: "center",
    paddingVertical: 6,
    gap: 2,
    borderRadius: radii.sm,
  },
  navPillActive: {
    backgroundColor: "transparent",
  },
  navBadge: {
    position: "absolute",
    top: -4,
    right: -10,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    backgroundColor: colors.deal,
    alignItems: "center",
    justifyContent: "center",
  },
  navBadgeText: {
    color: "#fff",
    fontSize: 9,
    fontWeight: "800",
  },
  navLabel: {
    fontSize: 9,
    color: colors.muted,
    fontWeight: "600",
  },
  navLabelActive: {
    color: colors.primary,
    fontWeight: "700",
  },
  cartSummary: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 8,
  },
  cartSummaryTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 4,
  },
  cartSummaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  cartSummaryTotalRow: {
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  cartSummaryTotalLabel: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "700",
  },
  cartSummaryTotalValue: {
    color: colors.deal,
    fontSize: 20,
    fontWeight: "700",
  },
  jsonPanel: {
    backgroundColor: colors.bgInput,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    marginTop: 4,
  },
  jsonText: {
    color: colors.textSoft,
    fontSize: 12,
    lineHeight: 18,
    fontFamily: "monospace",
  },
});
