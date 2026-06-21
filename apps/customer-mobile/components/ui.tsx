import React from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { formatAud } from "../lib/currency";
import { displayProductCode } from "../lib/normalize";
import { CUSTOMER_APP_NAME, CUSTOMER_APP_TAGLINE, CUSTOMER_BRAND_MARK, SUPPORT_EMAIL } from "../lib/brand";
import { colors, radii, spacing, typography } from "../theme";

export function AmbientBackground() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={[styles.orb, styles.orbGold]} />
      <View style={[styles.orb, styles.orbGoldMuted]} />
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

export function StatusBanner({ type, message }: { type: "notice" | "error"; message: string }) {
  return (
    <View style={[styles.banner, type === "error" ? styles.bannerError : styles.bannerNotice]}>
      <Text style={[styles.bannerText, type === "error" ? styles.errorText : styles.noticeText]}>
        {message}
      </Text>
    </View>
  );
}

export function LoadingSpinner() {
  return <ActivityIndicator color={colors.goldBright} size="small" />;
}

export function EmptyState({ message }: { message: string }) {
  return (
    <View style={styles.emptyState}>
      <Text style={typography.body}>{message}</Text>
    </View>
  );
}

export function LoadMoreButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return <SecondaryButton label={label} onPress={onPress} disabled={disabled} />;
}

export function ProductImage({ uri, size = 72 }: { uri?: string; size?: number }) {
  if (!uri) return null;
  return <Image source={{ uri }} style={{ width: size, height: size, borderRadius: radii.sm }} resizeMode="cover" />;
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

export function OfferCard({
  name,
  storeName,
  discountPercent,
  originalPrice,
  discountedPrice,
  quantity,
  expiryDate,
  isDamaged,
  barcode,
  sku,
  imageUrl,
  inList,
  saved,
  onDetails,
  onAddCart,
  onWishlist,
}: {
  name: string;
  storeName: string;
  discountPercent: number;
  originalPrice: number;
  discountedPrice: number;
  quantity: number;
  expiryDate: string;
  isDamaged: boolean;
  barcode?: string;
  sku?: string;
  imageUrl?: string;
  inList?: boolean;
  saved?: boolean;
  onDetails: () => void;
  onAddCart: () => void;
  onWishlist: () => void;
}) {
  return (
    <View style={styles.offerCard}>
      <View style={styles.offerHeaderRow}>
        <ProductImage uri={imageUrl} />
        <View style={{ flex: 1, gap: 4 }}>
          <View style={styles.offerTop}>
            <View style={styles.discountPill}>
              <Text style={styles.discountPillText}>{discountPercent}% OFF</Text>
            </View>
            {isDamaged ? (
              <View style={styles.damagedPill}>
                <Text style={styles.damagedPillText}>Imperfect Sale</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.offerName}>{name}</Text>
          <Text style={styles.offerMeta}>{storeName}</Text>
          <ProductCodeRow barcode={barcode} sku={sku} />
        </View>
      </View>
      <View style={styles.priceRow}>
        <Text style={styles.priceNow}>{formatAud(discountedPrice)}</Text>
        <Text style={styles.priceWas}>{formatAud(originalPrice)}</Text>
      </View>
      <Text style={styles.offerFoot}>
        {quantity} left · Exp {expiryDate?.slice(0, 10) ?? "—"}
      </Text>
      <ButtonRow>
        <PrimaryButton label="View" onPress={onDetails} />
        <SecondaryButton label={inList ? "✓ Listed" : "+ List"} onPress={onAddCart} compact active={inList} />
        <SecondaryButton label={saved ? "♥ Saved" : "♡ Save"} onPress={onWishlist} compact active={saved} />
      </ButtonRow>
    </View>
  );
}

export function BottomNav({
  active,
  onHome,
  onImperfectSale,
  onSearch,
  onAi,
  onList,
  onWishlist,
}: {
  active: string;
  onHome: () => void;
  onImperfectSale: () => void;
  onSearch: () => void;
  onAi: () => void;
  onList: () => void;
  onWishlist: () => void;
}) {
  const items = [
    { key: "home", label: "Deals", onPress: onHome },
    { key: "imperfectSale", label: "Imperfect", onPress: onImperfectSale },
    { key: "search", label: "Search", onPress: onSearch },
    { key: "ai", label: "AI", onPress: onAi },
    { key: "shoppingList", label: "List", onPress: onList },
    { key: "wishlist", label: "Saved", onPress: onWishlist },
  ];

  return (
    <View style={styles.bottomNav}>
      {items.map((item) => {
        const isActive = active === item.key;
        return (
          <Pressable key={item.key} onPress={item.onPress} style={styles.navItem}>
            <View style={[styles.navDot, isActive && styles.navDotActive]} />
            <Text style={[styles.navLabel, isActive && styles.navLabelActive]}>{item.label}</Text>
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

export function WishlistItemRow({
  name,
  storeName,
  category,
  unitPrice,
  barcode,
  sku,
  imageUrl,
  onOpen,
  onRemove,
  onAddCart,
}: {
  name: string;
  storeName: string;
  category: string;
  unitPrice: number;
  barcode?: string;
  sku?: string;
  imageUrl?: string;
  onOpen: () => void;
  onRemove: () => void;
  onAddCart: () => void;
}) {
  return (
    <View style={styles.lineItem}>
      <View style={styles.lineItemTop}>
        <ProductImage uri={imageUrl} size={56} />
        <View style={{ flex: 1 }}>
          <Text style={styles.lineItemName}>{name}</Text>
          <Text style={styles.offerMeta}>{storeName} · {category}</Text>
          <ProductCodeRow barcode={barcode} sku={sku} />
          <Text style={styles.lineItemPrice}>{formatAud(unitPrice)}</Text>
        </View>
      </View>
      <ButtonRow>
        <PrimaryButton label="View" onPress={onOpen} />
        <SecondaryButton label="+ List" onPress={onAddCart} compact />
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
}: {
  storeName: string;
  when: string;
  status: string;
  items: { productName: string; quantity: number }[];
}) {
  return (
    <View style={styles.lineItem}>
      <Text style={styles.lineItemName}>{storeName}</Text>
      <Text style={typography.caption}>{when}</Text>
      <Text style={styles.statusPill}>{status}</Text>
      {items.map((item, i) => (
        <Text key={`${item.productName}-${i}`} style={typography.body}>
          • {item.productName} × {item.quantity}
        </Text>
      ))}
    </View>
  );
}

export function StoreCard({
  name,
  city,
  address,
  distanceKm,
  onBrowse,
}: {
  name: string;
  city?: string;
  address?: string;
  distanceKm?: number;
  onBrowse?: () => void;
}) {
  return (
    <View style={styles.lineItem}>
      <Text style={styles.lineItemName}>{name}</Text>
      <Text style={typography.caption}>
        {[address, city].filter(Boolean).join(", ") || "Address not listed"}
      </Text>
      {distanceKm != null ? (
        <Text style={typography.caption}>{distanceKm.toFixed(1)} km away</Text>
      ) : null}
      {onBrowse ? <SecondaryButton label="Search this area" onPress={onBrowse} compact /> : null}
    </View>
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
          <Text style={typography.label}>Suggested deals</Text>
          {offers.map((offer) => (
            <Pressable key={offer.productId} onPress={() => onOpenProduct(offer.productId)} style={styles.aiOffer}>
              <Text style={styles.lineItemName}>{offer.productName}</Text>
              <Text style={typography.caption}>
                {offer.storeName} · {offer.discountPercent}% off · {formatAud(offer.discountedPrice)}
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
    opacity: 0.35,
  },
  orbGold: {
    width: 280,
    height: 280,
    top: -80,
    right: -60,
    backgroundColor: colors.gold,
  },
  orbGoldMuted: {
    width: 220,
    height: 220,
    bottom: 120,
    left: -80,
    backgroundColor: colors.goldMuted,
  },
  hero: {
    backgroundColor: colors.bgElevated,
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  brandMark: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.gold,
    alignItems: "center",
    justifyContent: "center",
  },
  brandMarkText: {
    fontSize: 24,
    fontWeight: "700",
    color: "#1a1510",
  },
  brandTitle: {
    fontSize: 26,
    fontWeight: "600",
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
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  input: {
    backgroundColor: colors.bgInput,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  btnPrimary: {
    backgroundColor: colors.gold,
    borderRadius: radii.sm,
    paddingVertical: 12,
    paddingHorizontal: 16,
    minWidth: 88,
    alignItems: "center",
  },
  btnPrimaryText: {
    color: "#1a1510",
    fontWeight: "700",
    fontSize: 14,
  },
  btnSecondary: {
    backgroundColor: "rgba(255,255,255,0.03)",
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 12,
    paddingHorizontal: 14,
    minWidth: 72,
    alignItems: "center",
  },
  btnSecondaryText: {
    color: colors.goldBright,
    fontWeight: "600",
    fontSize: 14,
  },
  btnCompact: {
    minWidth: 56,
    paddingHorizontal: 10,
  },
  btnPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.98 }],
  },
  btnSecondaryPressed: {
    backgroundColor: colors.goldDim,
    borderColor: colors.borderGold,
  },
  btnSecondaryActive: {
    backgroundColor: colors.goldDimStrong,
    borderColor: colors.borderGold,
  },
  btnSecondaryTextActive: {
    color: colors.goldBright,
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
  bannerNotice: {
    backgroundColor: colors.successDim,
    borderColor: colors.borderGold,
  },
  bannerError: {
    backgroundColor: colors.errorDim,
    borderColor: "rgba(212,175,90,0.35)",
  },
  bannerText: { fontSize: 13, lineHeight: 18 },
  noticeText: { color: colors.success },
  errorText: { color: colors.error },
  offerCard: {
    backgroundColor: colors.bgElevated,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  offerHeaderRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  codeRow: {
    color: colors.muted,
    fontSize: 11,
    fontFamily: "monospace",
  },
  emptyState: {
    paddingVertical: spacing.md,
  },
  lineItem: {
    backgroundColor: colors.bgElevated,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
    marginTop: spacing.sm,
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
    color: colors.goldBright,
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
    color: colors.goldBright,
    fontSize: 12,
    fontWeight: "700",
    backgroundColor: colors.goldDim,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    overflow: "hidden",
  },
  nutritionBox: {
    backgroundColor: colors.goldDim,
    borderRadius: radii.sm,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderGold,
    gap: 4,
  },
  aiOffer: {
    backgroundColor: colors.bgElevated,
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
    backgroundColor: colors.goldDim,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: colors.borderGold,
  },
  discountPillText: {
    color: colors.goldBright,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  damagedPill: {
    backgroundColor: colors.goldDimStrong,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: colors.borderGold,
  },
  damagedPillText: {
    color: colors.goldBright,
    fontSize: 11,
    fontWeight: "700",
  },
  offerName: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "600",
    lineHeight: 22,
  },
  offerMeta: {
    color: colors.muted,
    fontSize: 13,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 10,
  },
  priceNow: {
    color: colors.goldBright,
    fontSize: 22,
    fontWeight: "700",
  },
  priceWas: {
    color: colors.muted,
    fontSize: 14,
    textDecorationLine: "line-through",
  },
  offerFoot: {
    color: colors.muted,
    fontSize: 12,
  },
  bottomNav: {
    position: "absolute",
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.md,
    flexDirection: "row",
    backgroundColor: "rgba(18,17,20,0.95)",
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingVertical: 10,
    paddingHorizontal: 6,
    justifyContent: "space-around",
  },
  navItem: {
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 2,
    minWidth: 44,
  },
  navDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: "transparent",
  },
  navDotActive: {
    backgroundColor: colors.goldBright,
    width: 20,
    height: 4,
    borderRadius: 2,
  },
  navLabel: {
    fontSize: 10,
    color: colors.muted,
    fontWeight: "600",
  },
  navLabelActive: {
    color: colors.goldBright,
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
