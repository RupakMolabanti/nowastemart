import React from "react";
import { FeedHeader } from "../components/layout";
import { OfferFeed, type OfferFeedHandlers, type OfferFeedOffer } from "../components/OfferFeed";

type DealsScreenProps = {
  offers: OfferFeedOffer[];
  loading: boolean;
  hasMore: boolean;
  onLoadMore: () => void;
  offerHandlers: OfferFeedHandlers;
};

export function DealsScreen({ offers, loading, hasMore, onLoadMore, offerHandlers }: DealsScreenProps) {
  return (
    <>
      <FeedHeader
        label="Offers"
        title="Deals near you"
        description="Fresh supermarket specials available right now."
      />
      <OfferFeed
        offers={offers}
        loading={loading}
        hasMore={hasMore}
        loadMoreLabel="More deals"
        onLoadMore={onLoadMore}
        emptyTitle="No deals right now"
        emptyMessage={loading ? "Loading deals…" : "No deals right now. Check back soon."}
        {...offerHandlers}
      />
    </>
  );
}