import React from "react";
import { EmptyState, LoadMoreButton, OfferCard } from "./ui";

export type OfferFeedOffer = {
  productId: string;
  storeId: string;
  productName: string;
  storeName: string;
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
  onDetails: (productId: string) => void;
  onAddCart: (productId: string) => void;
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
  hasMore?: boolean;
  loadMoreLabel?: string;
  onLoadMore?: () => void;
} & OfferFeedHandlers;

export function OfferFeed({
  offers,
  emptyTitle,
  emptyMessage,
  loading,
  hasMore,
  loadMoreLabel = "Load more",
  onLoadMore,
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
    return (
      <EmptyState
        title={emptyTitle}
        hint={emptyMessage ?? (loading ? "Loading…" : undefined)}
      />
    );
  }

  return (
    <>
      {offers.map((offer) => (
        <OfferCard
          key={`${offer.productId}-${offer.storeId}`}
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
          onDetails={() => onDetails(offer.productId)}
          onAddCart={() => onAddCart(offer.productId)}
          onIncrease={() => onIncrease(offer.productId, offer.availableQuantity)}
          onDecrease={() => onDecrease(offer.productId)}
          onRemove={() => onRemove(offer.productId)}
          onNotifyMe={() => onToggleWatch(offer.productId)}
        />
      ))}
      {hasMore && onLoadMore ? (
        <LoadMoreButton label={loadMoreLabel} disabled={loading} onPress={onLoadMore} />
      ) : null}
    </>
  );
}
