import React from "react";
import { View, StyleSheet } from "react-native";
import { EmptyState, OfferCard, PaginationBar } from "./ui";
import { spacing } from "../theme";

export type OfferFeedOffer = {
  productId: string;
  storeId: string;
  productName: string;
  storeName: string;
  category?: string;
  discountPercent: number;
  originalPrice: number;
  discountedPrice: number;
  availableQuantity: number;
  expiryLabel: string | null;
  isDamaged: boolean;
  barcode?: string;
  sku?: string;
  imageUrl?: string;
};

export type OfferFeedHandlers = {
  cartQtyForProduct: (productId: string) => number;
  isWatching: (productId: string) => boolean;
  onDetails: (productId: string, storeId: string) => void;
  onAddCart: (productId: string, storeId: string, storeName: string) => void;
  onIncrease: (productId: string, maxQuantity: number) => void;
  onDecrease: (productId: string) => void;
  onRemove: (productId: string) => void;
  onToggleWatch: (productId: string) => void;
};

type OfferFeedProps = {
  offers: OfferFeedOffer[];
  emptyTitle?: string;
  emptyMessage?: string;
  loading?: boolean;
  page?: number;
  hasMore?: boolean;
  onPageChange?: (page: number) => void;
  grid?: boolean;
  compact?: boolean;
  showPager?: boolean;
} & OfferFeedHandlers;

export function OfferFeed({
  offers,
  emptyTitle,
  emptyMessage,
  loading,
  page = 1,
  hasMore,
  onPageChange,
  grid = true,
  compact = false,
  showPager = true,
  cartQtyForProduct,
  isWatching,
  onDetails,
  onAddCart,
  onIncrease,
  onDecrease,
  onRemove,
  onToggleWatch,
}: OfferFeedProps) {
  if (offers.length === 0) {
    return <EmptyState title={emptyTitle} hint={emptyMessage ?? (loading ? "Loading..." : undefined)} />;
  }

  const cards = offers.map((offer) => (
    <View key={`${offer.productId}-${offer.storeId}`} style={grid ? styles.gridItem : styles.railItem}>
      <OfferCard
        name={offer.productName}
        storeName={offer.storeName}
        discountPercent={offer.discountPercent}
        originalPrice={offer.originalPrice}
        discountedPrice={offer.discountedPrice}
        quantity={offer.availableQuantity}
        expiryLabel={offer.expiryLabel}
        isDamaged={offer.isDamaged}
        barcode={offer.barcode}
        sku={offer.sku}
        imageUrl={offer.imageUrl}
        cartQty={cartQtyForProduct(offer.productId)}
        watching={isWatching(offer.productId)}
        compact={compact || grid}
        onDetails={() => onDetails(offer.productId, offer.storeId)}
        onAddCart={() => onAddCart(offer.productId, offer.storeId, offer.storeName)}
        onIncrease={() => onIncrease(offer.productId, offer.availableQuantity)}
        onDecrease={() => onDecrease(offer.productId)}
        onRemove={() => onRemove(offer.productId)}
        onNotifyMe={() => onToggleWatch(offer.productId)}
      />
    </View>
  ));

  const showPageControls = showPager && onPageChange && (page > 1 || hasMore);

  return (
    <>
      <View style={grid ? styles.grid : styles.rail}>{cards}</View>
      {showPageControls ? (
        <PaginationBar
          page={page}
          hasMore={Boolean(hasMore)}
          loading={loading}
          onPrev={() => onPageChange(Math.max(1, page - 1))}
          onNext={() => onPageChange(page + 1)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  gridItem: { width: "48.5%" },
  rail: {
    flexDirection: "row",
    flexWrap: "nowrap",
    gap: spacing.sm,
  },
  railItem: { width: 148 },
});