import React from "react";
import { Text, View } from "react-native";
import {
  ButtonRow,
  Card,
  CartQtyControls,
  PrimaryButton,
  ProductCodeRow,
  ProductImage,
  SecondaryButton,
  SectionTitle,
} from "../components/ui";
import { formatAud } from "../lib/currency";
import { colors, typography } from "../theme";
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
}: ProductScreenProps) {
  return (
    <Card>
      <Text style={typography.label}>Product</Text>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <ProductImage uri={imageUrl} size={88} />
        <View style={{ flex: 1, gap: 4 }}>
          <SectionTitle>{productName}</SectionTitle>
          <Text style={typography.caption}>{category}</Text>
          <ProductCodeRow barcode={barcode} sku={sku} />
        </View>
      </View>
      {description ? <Text style={typography.body}>{description}</Text> : null}
      {outOfStock ? (
        <View style={{ marginTop: 8, padding: 10, borderRadius: 10, backgroundColor: colors.errorDim }}>
          <Text style={{ color: colors.error, fontWeight: "700" }}>Out of stock</Text>
          <Text style={typography.body}>
            This product isn’t available to add right now. Tap Notify me and we’ll alert you when it’s back.
          </Text>
        </View>
      ) : bestPrice != null ? (
        <Text style={{ color: bestDiscountPercent > 0 ? colors.deal : colors.primary, fontSize: 24, fontWeight: "700" }}>
          {formatAud(bestPrice)}{" "}
          {showStrikethrough ? (
            <Text style={{ fontSize: 14, color: colors.muted, textDecorationLine: "line-through" }}>
              {formatAud(unitPrice)}
            </Text>
          ) : null}
        </Text>
      ) : (
        <Text style={{ color: colors.primary, fontSize: 24, fontWeight: "700" }}>{formatAud(unitPrice)}</Text>
      )}
      {nutritionSummary ? (
        <View style={{ marginTop: 8 }}>
          <Text style={typography.label}>Nutrition</Text>
          <Text style={typography.body}>{nutritionSummary}</Text>
        </View>
      ) : null}
      {storeSummaries.length > 0 ? (
        <>
          <Text style={typography.label}>Available at</Text>
          {storeSummaries.map((store) => (
            <Text key={store.storeId} style={typography.body}>
              {store.storeName}: {formatAud(store.price)}
              {store.discountPercent > 0 ? ` · ${store.discountPercent}% off` : ""}
              {store.quantity > 0
                ? ` · ${store.quantity} left${store.expiryLabel ? ` · ${store.expiryLabel}` : ""}`
                : " · Out of stock"}
            </Text>
          ))}
        </>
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
      <SecondaryButton label="Enquire about this product" onPress={onEnquire} disabled={loading} />
    </Card>
  );
}
