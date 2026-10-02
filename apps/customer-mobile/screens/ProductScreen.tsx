import React from "react";
import { Pressable, Text, View } from "react-native";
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
import { formatDiscountPercent } from "../lib/format";
import { colors, radii, spacing, typography } from "../theme";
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
  barcode,
  sku,
  unitPrice,
  nutritionSummary,
  storeName,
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
  return (
    <>
      <ScrollingNoticeBanner text={PRODUCT_NAME_VARIANCE_NOTICE} />
      <Card>
        <Text style={typography.label}>Product</Text>
        <View style={{ alignItems: "center", gap: spacing.sm, marginBottom: spacing.sm }}>
          <ProductImage uri={imageUrl} size={160} />
        </View>
        <SectionTitle>{productName}</SectionTitle>
        <Text style={typography.caption}>{category}</Text>
        {storeName ? (
          <Text style={{ ...typography.body, color: colors.primary, fontWeight: "600", marginTop: 4 }}>
            At {storeName}
          </Text>
        ) : null}
        {description ? <Text style={typography.body}>{description}</Text> : null}
        {outOfStock ? (
          <View
            style={{
              marginTop: spacing.sm,
              padding: spacing.sm,
              borderRadius: radii.sm,
              backgroundColor: colors.errorDim,
              gap: 4,
            }}
          >
            <Text style={{ color: colors.error, fontWeight: "700" }}>Out of stock</Text>
            <Text style={typography.body}>
              This product is not available to add right now. Tap Notify me and we will alert you when it is back.
            </Text>
          </View>
        ) : bestPrice != null ? (
          <Text
            style={{
              color: bestDiscountPercent > 0 ? colors.deal : colors.primary,
              fontSize: 28,
              fontWeight: "700",
              marginTop: spacing.sm,
            }}
          >
            {formatAud(bestPrice)}
            {showStrikethrough ? (
              <Text style={{ fontSize: 14, color: colors.muted, textDecorationLine: "line-through" }}>
                {" "}
                {formatAud(unitPrice)}
              </Text>
            ) : null}
          </Text>
        ) : (
          <Text style={{ color: colors.primary, fontSize: 28, fontWeight: "700", marginTop: spacing.sm }}>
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
        <ButtonRow>
          {outOfStock ? (
            <PrimaryButton
              label={watching ? "Watching — tap to stop" : "Notify me"}
              onPress={onToggleWatch}
              disabled={loading}
            />
          ) : productCartQty > 0 ? null : (
            <PrimaryButton label="Add to cart" onPress={onAddToCart} disabled={loading} />
          )}
        </ButtonRow>
        {!outOfStock && productCartQty > 0 ? (
          <CartQtyControls
            quantity={productCartQty}
            maxQuantity={maxCartQuantity}
            onIncrease={onIncrease}
            onDecrease={onDecrease}
            onRemove={onRemove}
          />
        ) : null}
        <SecondaryButton label="Inquire about this product" onPress={onEnquire} disabled={loading} />
        {(bestDiscountPercent > 0 || showStrikethrough) ? (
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
            const detail = `${formatAud(store.price)}${
              store.discountPercent > 0 ? ` · ${formatDiscountPercent(store.discountPercent)}% off` : ""
            }${store.quantity > 0 ? ` · ${store.quantity} left` : " · out of stock"}`;
            return (
              <View key={store.storeId} style={{ paddingVertical: 8, gap: 4 }}>
                <Text style={{ ...typography.body, fontWeight: "700" }}>{store.storeName}</Text>
                <Text style={typography.caption}>{detail}</Text>
                {onOpenStore ? (
                  <Pressable
                    onPress={() => onOpenStore(store.storeId)}
                    style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1, alignSelf: "flex-start" })}
                    accessibilityRole="button"
                    accessibilityLabel={`View more in ${store.storeName}`}
                  >
                    <Text style={{ ...typography.body, color: colors.primary, fontWeight: "600", textDecorationLine: "underline" }}>
                      {`View more in ${store.storeName}`}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </Card>
      ) : null}
    </>
  );
}
