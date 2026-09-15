import React from "react";
import { FeedHeader } from "../components/layout";
import { OfferFeed, type OfferFeedHandlers, type OfferFeedOffer } from "../components/OfferFeed";

type ImperfectSaleScreenProps = {
  offers: OfferFeedOffer[];
  loading: boolean;
  hasMore: boolean;
  onLoadMore: () => void;
  offerHandlers: OfferFeedHandlers;
};

export function ImperfectSaleScreen({
  offers,
  loading,
  hasMore,
  onLoadMore,
  offerHandlers,
}: ImperfectSaleScreenProps) {
  return (
    <>
      <FeedHeader
        label="Clearance"
        title="Imperfect sale picks"
        description="Packaging dents, short-dated, or clearance lines — same quality, lower price."
      />
      <OfferFeed
        offers={offers}
        loading={loading}
        hasMore={hasMore}
        onLoadMore={onLoadMore}
        emptyTitle="Nothing on clearance"
        emptyMessage="No imperfect-sale items right now."
        {...offerHandlers}
      />
    </>
  );
}
