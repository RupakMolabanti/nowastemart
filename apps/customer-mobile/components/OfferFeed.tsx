import React from "react";
import { Platform, View, StyleSheet } from "react-native";
import { useFeedScrollY } from "../lib/feedScroll";
import { EmptyState, OfferCard } from "./ui";
import { colors, radii, spacing } from "../theme";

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
  onOpenStore?: (storeId: string, storeName: string) => void;
};

type OfferFeedProps = {
  offers: OfferFeedOffer[];
  emptyTitle?: string;
  emptyMessage?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  loading?: boolean;
  page?: number;
  hasMore?: boolean;
  onPageChange?: (page: number) => void;
  grid?: boolean;
  compact?: boolean;
  showPager?: boolean;
} & OfferFeedHandlers;

function ProductSkeletonGrid({ count = 4 }: { count?: number }) {
  return (
    <View style={styles.grid}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={`sk-${i}`} style={styles.gridItem}>
          <View style={styles.skeletonCard}>
            <View style={styles.skeletonImage} />
            <View style={styles.skeletonLine} />
            <View style={[styles.skeletonLine, styles.skeletonLineShort]} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function OfferFeed({
  offers,
  emptyTitle,
  emptyMessage,
  emptyActionLabel,
  onEmptyAction,
  loading,
  page: _page = 1,
  hasMore: _hasMore,
  onPageChange: _onPageChange,
  grid = true,
  compact = false,
  showPager: _showPager = false,
  cartQtyForProduct,
  isWatching,
  onDetails,
  onAddCart,
  onIncrease,
  onDecrease,
  onRemove,
  onToggleWatch,
  onOpenStore,
}: OfferFeedProps) {
  const scrollY = useFeedScrollY();
  if (offers.length === 0 && loading) {
    return grid ? <ProductSkeletonGrid /> : <ProductSkeletonGrid count={2} />;
  }

  if (offers.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        hint={emptyMessage ?? "No products yet."}
        actionLabel={emptyActionLabel}
        onAction={onEmptyAction}
      />
    );
  }

  const cards = offers.map((offer, index) => {
    // Keep only a window of photos decoded. Holding every full-size photo crashed iOS after a few minutes,
    // and the disk cache then crashed the next launch.
    const row = Math.floor(Math.max(0, scrollY) / 260);
    const windowStart = Math.max(0, row * 2 - 4);
    const showImage =
      Platform.OS !== "ios" || !grid || index < 8 || (index >= windowStart && index < windowStart + 16);
    return (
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
        imageUrl={showImage ? offer.imageUrl : undefined}
        imagePriority={index < 6 ? "high" : "low"}
        cartQty={cartQtyForProduct(offer.productId)}
        watching={isWatching(offer.productId)}
        compact={compact || grid}
        onDetails={() => onDetails(offer.productId, offer.storeId)}
        onAddCart={() => onAddCart(offer.productId, offer.storeId, offer.storeName)}
        onIncrease={() => onIncrease(offer.productId, offer.availableQuantity)}
        onDecrease={() => onDecrease(offer.productId)}
        onRemove={() => onRemove(offer.productId)}
        onNotifyMe={() => onToggleWatch(offer.productId)}
        onOpenStore={onOpenStore ? () => onOpenStore(offer.storeId, offer.storeName) : undefined}
      />
    </View>
    );
  });

  return (
    <>
      <View style={grid ? styles.grid : styles.rail}>{cards}</View>
      {loading && offers.length > 0 ? (
        <EmptyState title="Loading more" hint="Fetching the next products…" />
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
  skeletonCard: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    backgroundColor: colors.bgElevated,
  },
  skeletonImage: {
    width: "100%",
    aspectRatio: 1,
    backgroundColor: colors.bgMuted,
  },
  skeletonLine: {
    height: 12,
    marginHorizontal: 10,
    marginTop: 10,
    borderRadius: 6,
    backgroundColor: colors.bgMuted,
  },
  skeletonLineShort: {
    width: "55%",
    marginBottom: 14,
    marginTop: 8,
  },
});
