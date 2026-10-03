import React from "react";
import { Text, View, StyleSheet } from "react-native";
import { OfferFeed, type OfferFeedHandlers, type OfferFeedOffer } from "../components/OfferFeed";
import { ProductFilters } from "../components/ProductFilters";
import { APP_ONLY_OFFERS_NOTICE } from "../lib/copy";
import { colors } from "../theme";

type DealsScreenProps = {
  offers: OfferFeedOffer[];
  loading: boolean;
  page: number;
  hasMore: boolean;
  onPageChange: (page: number) => void;
  offerHandlers: OfferFeedHandlers;
};

export function DealsScreen({ offers, loading, page, hasMore, onPageChange, offerHandlers }: DealsScreenProps) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Deals near you</Text>
      <Text style={styles.sub}>Specials selling now at nearby stores.</Text>
      <Text style={styles.note}>{APP_ONLY_OFFERS_NOTICE}</Text>
      <ProductFilters offers={offers} loading={loading}>
        {(filtered) => (
          <OfferFeed
            offers={filtered}
            grid
            loading={loading}
            page={page}
            hasMore={hasMore}
            onPageChange={onPageChange}
            emptyTitle="No deals right now"
            emptyMessage="No deals match these filters."
            {...offerHandlers}
          />
        )}
      </ProductFilters>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  title: { fontSize: 20, fontWeight: "800", color: colors.text },
  sub: { fontSize: 13, color: colors.muted, marginBottom: 4 },
  note: { fontSize: 12, color: "#475569", lineHeight: 17, marginBottom: 4, fontWeight: "500" },
});
