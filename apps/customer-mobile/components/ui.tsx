import React from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { Image } from "expo-image";
import { formatAud } from "../lib/currency";
import { calculatePlatformFee } from "../lib/platformFee";
import { displayProductCode } from "../lib/normalize";
import { CUSTOMER_APP_NAME, CUSTOMER_APP_TAGLINE, CUSTOMER_BRAND_MARK, SUPPORT_EMAIL } from "../lib/brand";
import { colors, radii, shadows, spacing, typography } from "../theme";

/** Soft mint wash on shop screens; light green orbs on auth. */
export function AmbientBackground({ subtle }: { subtle?: boolean } = {}) {
  if (subtle) {
    return (
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bgSoft }]} pointerEvents="none" />
    );
  }
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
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
          <Text style={styles.brandMarkText}>{CUSTOMER_BRAND_MARK}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.brandTitle}>{CUSTOMER_APP_NAME}</Text>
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

export function LoadingSpinner() {
  return <ActivityIndicator color={colors.primary} size="small" />;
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

export function ProductImage({ uri, size = 72 }: { uri?: string; size?: number }) {
  if (!uri) {
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: radii.sm,
          backgroundColor: colors.bgMuted,
          borderWidth: 1,
          borderColor: colors.border,
        }}
      />
    );
  }
  return (
    <Image
      source={{ uri }}
      style={{ width: size, height: size, borderRadius: radii.sm }}
      contentFit="cover"
      cachePolicy="memory-disk"
      recyclingKey={uri}
      transition={120}
    />
  );
}

export function ProductCodeRow({ barcode, sku }: { barcode?: string; sku?: string }) {
  const code = displayProductCode(barcode, sku);
  if (code === "—") return null;
  return (
    <Text style={styles.codeRow}>
      EAN {code}
      {sku && barcode && sku !== barcode ? ` · SKU ${sku}` : ""}
    </Text>
  );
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
  cartQty = 0,
  watching,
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
  cartQty?: number;
  watching?: boolean;
  onDetails: () => void;
  onAddCart: () => void;
  onIncrease?: () => void;
  onDecrease?: () => void;
  onRemove?: () => void;
  onNotifyMe?: () => void;
}) {
  const outOfStock = quantity <= 0;
  const hasDeal = discountPercent > 0;
  const inCart = cartQty > 0;
  const price = hasDeal ? discountedPrice : originalPrice;
  return (
    <View style={[styles.offerCard, outOfStock && styles.offerCardOos]}>
      <View style={styles.offerHeaderRow}>
        <ProductImage uri={imageUrl} size={96} />
        <View style={{ flex: 1, gap: 6 }}>
          <View style={styles.offerTop}>
            {outOfStock ? (
              <View style={styles.oosPill}>
                <Text style={styles.oosPillText}>Out of stock</Text>
              </View>
            ) : hasDeal ? (
              <View style={styles.discountPill}>
                <Text style={styles.discountPillText}>{discountPercent}% OFF</Text>
              </View>
            ) : null}
            {isDamaged ? (
              <View style={styles.damagedPill}>
                <Text style={styles.damagedPillText}>Imperfect Sale</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.offerName} numberOfLines={2}>
            {name}
          </Text>
          <Text style={styles.offerStore}>{storeName}</Text>
          <ProductCodeRow barcode={barcode} sku={sku} />
        </View>
      </View>
      <Text style={styles.offerUnified}>
        <Text style={styles.offerUnifiedPrice}>{formatAud(price)}</Text>
        {hasDeal && !outOfStock ? <Text style={styles.priceWas}> {formatAud(originalPrice)}</Text> : null}
        {outOfStock ? " · currently unavailable" : ` · ${quantity} left`}
        {!outOfStock && expiryLabel ? ` · ${expiryLabel}` : ""}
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
  onHome,
  onDeals,
  onList,
  onOrders,
}: {
  active: "home" | "deals" | "list" | "orders";
  onHome: () => void;
  onDeals: () => void;
  onList: () => void;
  onOrders: () => void;
}) {
  const items = [
    { key: "home" as const, label: "Home", onPress: onHome },
    { key: "deals" as const, label: "Deals", onPress: onDeals },
    { key: "list" as const, label: "Cart", onPress: onList },
    { key: "orders" as const, label: "Orders", onPress: onOrders },
  ];

  return (
    <View style={styles.bottomNav}>
      {items.map((item) => {
        const isActive = active === item.key;
        return (
          <Pressable key={item.key} onPress={item.onPress} style={styles.navItem}>
            <View style={[styles.navPill, isActive && styles.navPillActive]}>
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
  /** When omitted, fee is estimated as 5% + A$0.40 (same as server). */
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
  barcode,
  sku,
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
          <Text style={styles.lineItemName}>{name}</Text>
          <ProductCodeRow barcode={barcode} sku={sku} />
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
          • {item.productName} × {item.quantity}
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
    productName: string;
    storeName: string;
    discountedPrice: number;
    discountPercent: number;
  }[];
  onOpenProduct: (productId: string) => void;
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
            <Pressable key={offer.productId} onPress={() => onOpenProduct(offer.productId)} style={styles.aiOffer}>
              <Text style={styles.lineItemName}>{offer.productName}</Text>
              <Text style={typography.caption}>
                {offer.storeName}
                {offer.discountPercent > 0 ? ` · ${offer.discountPercent}% off` : ""} · {formatAud(offer.discountedPrice)}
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
    opacity: 0.22,
  },
  orbLeaf: {
    width: 200,
    height: 200,
    bottom: 60,
    left: -60,
    backgroundColor: colors.teal,
    opacity: 0.14,
  },
  hero: {
    backgroundColor: colors.bgSurface,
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
    width: 44,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  brandMarkText: {
    fontSize: 22,
    fontWeight: "700",
    color: colors.onPrimary,
  },
  brandTitle: {
    fontSize: 24,
    fontWeight: "700",
    color: colors.text,
    letterSpacing: -0.3,
  },
  brandSub: {
    marginTop: 4,
    fontSize: 13,
    color: colors.muted,
    lineHeight: 18,
  },
  card: {
    backgroundColor: colors.bgSurface,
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
    alignItems: "center",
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
    backgroundColor: colors.bgSurface,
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
    backgroundColor: colors.bgSurface,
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
  bottomNav: {
    position: "absolute",
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.md,
    flexDirection: "row",
    backgroundColor: colors.bgSurface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 6,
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
    paddingVertical: 10,
    borderRadius: radii.sm,
  },
  navPillActive: {
    backgroundColor: colors.primaryDim,
    borderWidth: 1,
    borderColor: colors.borderAccent,
  },
  navLabel: {
    fontSize: 11,
    color: colors.muted,
    fontWeight: "600",
  },
  navLabelActive: {
    color: colors.primaryMuted,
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
