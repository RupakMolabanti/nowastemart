import React from "react";
import { Text, View } from "react-native";
import {
  ButtonRow,
  Card,
  CartQtyControls,
  PrimaryButton,
  ProductImage,
  SecondaryButton,
  SectionTitle,
} from "../components/ui";
import { ScrollingNoticeBanner } from "../components/ScrollingNoticeBanner";
import { APP_ONLY_OFFERS_NOTICE, PRODUCT_NAME_VARIANCE_NOTICE } from "../lib/copy";
import { formatAud } from "../lib/currency";
import { toCustomerProductName } from "../lib/displayName";
import { formatDiscountPercent } from "../lib/format";
import { colors, radii, spacing, typography, fonts } from "../theme";
import type { ProductStoreSummary } from "./types";

type ProductScreenProps = {
  productName: string;
  category: string;
  description?: string;
  imageUrl?: string;
  barcode?: string;
  sku?: string;
  unitPrice: number;
  nutritionSummary?: string;
  storeName?: string;
  storeId?: string;
  storeSummaries: ProductStoreSummary[];
  outOfStock: boolean;
  bestPrice: number | null;
  bestDiscountPercent: number;
  showStrikethrough: boolean;
  productCartQty: number;
  maxCartQuantity?: number;
  watching: boolean;
  loading: boolean;
  onToggleWatch: () => void;
  onAddToCart: () => void;
  onIncrease: () => void;
  onDecrease: () => void;
  onRemove: () => void;
  onEnquire: () => void;
  onOpenStore?: (storeId: string) => void;
};

export function ProductScreen({
  productName,
  category,
  description,
  imageUrl,
  unitPrice,
  nutritionSummary,
  storeName,
  storeId,
  storeSummaries,
  outOfStock,
  bestPrice,
  bestDiscountPercent,
  showStrikethrough,
  productCartQty,
  maxCartQuantity,
  watching,
  loading,
  onToggleWatch,
  onAddToCart,
  onIncrease,
  onDecrease,
  onRemove,
  onEnquire,
  onOpenStore,
}: ProductScreenProps) {
  const displayName = toCustomerProductName(productName);
  const roundedOff = formatDiscountPercent(bestDiscountPercent);
  // Never show Add to cart when the selected offer has no sellable stock.
  const effectivelyOutOfStock =
    outOfStock || (typeof maxCartQuantity === "number" && maxCartQuantity <= 0);

  return (
    <>
      <ScrollingNoticeBanner text={PRODUCT_NAME_VARIANCE_NOTICE} />
      <Card>
        <View style={{ alignItems: "center", gap: spacing.sm, marginBottom: spacing.sm }}>
          <ProductImage uri={imageUrl} size={220} category={category} label={displayName} />
        </View>
        <SectionTitle>{displayName}</SectionTitle>
        <Text style={typography.caption}>{category}</Text>
        {storeName ? (
          <Text style={{ ...typography.body, color: colors.primary, fontFamily: fonts.semibold, marginTop: 4 }}>
            At {storeName}
          </Text>
        ) : null}
        {description ? <Text style={typography.body}>{description}</Text> : null}
        {effectivelyOutOfStock ? (
          <View
            style={{
              marginTop: spacing.sm,
              padding: spacing.sm,
              borderRadius: radii.sm,
              backgroundColor: colors.errorDim,
              gap: 4,
            }}
          >
            <Text style={{ color: colors.error, fontFamily: fonts.bold }}>Out of stock</Text>
            <Text style={typography.body}>
              This product is not available to add right now. Tap Notify me and we will alert you when it is back.
            </Text>
          </View>
        ) : bestPrice != null ? (
          <Text
            style={{
              color: roundedOff > 0 ? colors.deal : colors.primary,
              fontSize: 28,
              fontFamily: fonts.bold,
              marginTop: spacing.sm,
            }}
          >
            {formatAud(bestPrice)}
            {showStrikethrough && roundedOff > 0 ? (
              <Text style={{ fontSize: 14, color: colors.muted, textDecorationLine: "line-through" }}>
                {" "}
                {formatAud(unitPrice)}
              </Text>
            ) : null}
            {roundedOff > 0 ? (
              <Text style={{ fontSize: 14, color: colors.deal, fontFamily: fonts.bold }}> · {roundedOff}% OFF</Text>
            ) : null}
          </Text>
        ) : (
          <Text style={{ color: colors.primary, fontSize: 28, fontFamily: fonts.bold, marginTop: spacing.sm }}>
            {formatAud(unitPrice)}
          </Text>
        )}
        {nutritionSummary ? (
          <View
            style={{
              marginTop: spacing.sm,
              padding: spacing.sm,
              borderRadius: radii.sm,
              backgroundColor: colors.bgMuted,
              gap: 4,
            }}
          >
            <Text style={typography.label}>Nutrition</Text>
            <Text style={typography.body}>{nutritionSummary}</Text>
          </View>
        ) : null}
        {effectivelyOutOfStock ? (
          <ButtonRow>
            <PrimaryButton
              label={watching ? "Watching — tap to stop" : "Notify me"}
              onPress={onToggleWatch}
              disabled={loading}
            />
            {storeId && onOpenStore ? (
              <SecondaryButton
                label="Get products from this store"
                onPress={() => onOpenStore(storeId)}
                fill
              />
            ) : null}
          </ButtonRow>
        ) : productCartQty > 0 ? (
          <>
            <CartQtyControls
              quantity={productCartQty}
              maxQuantity={maxCartQuantity}
              onIncrease={onIncrease}
              onDecrease={onDecrease}
              onRemove={onRemove}
            />
            {storeId && onOpenStore ? (
              <SecondaryButton
                label="Get products from this store"
                onPress={() => onOpenStore(storeId)}
                fill
              />
            ) : null}
          </>
        ) : (
          <ButtonRow>
            <PrimaryButton label="Add to cart" onPress={onAddToCart} disabled={loading} />
            {storeId && onOpenStore ? (
              <SecondaryButton
                label="Get products from this store"
                onPress={() => onOpenStore(storeId)}
                fill
              />
            ) : null}
          </ButtonRow>
        )}
        <SecondaryButton label="Ask the store about this product" onPress={onEnquire} disabled={loading} />
        {roundedOff > 0 || showStrikethrough ? (
          <Text style={{ ...typography.caption, color: colors.muted, marginTop: spacing.sm }}>
            {APP_ONLY_OFFERS_NOTICE}
          </Text>
        ) : null}
      </Card>

      {storeSummaries.length > 0 ? (
        <Card>
          <Text style={typography.label}>Availability</Text>
          <SectionTitle>Available at</SectionTitle>
          {storeSummaries.map((store) => {
            const off = formatDiscountPercent(store.discountPercent);
            const detail = `${formatAud(store.price)}${
              off > 0 ? ` · ${off}% off` : ""
            }${store.quantity > 0 ? ` · ${store.quantity} left` : " · out of stock"}`;
            return (
              <View key={store.storeId} style={{ paddingVertical: 8, gap: 4 }}>
                <Text style={{ ...typography.body, fontFamily: fonts.bold }}>{store.storeName}</Text>
                <Text style={typography.caption}>{detail}</Text>
              </View>
            );
          })}
        </Card>
      ) : null}
    </>
  );
}
