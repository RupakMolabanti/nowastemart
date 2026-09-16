import React from "react";
import { Text, View, StyleSheet } from "react-native";
import { OfferFeed, type OfferFeedHandlers, type OfferFeedOffer } from "../components/OfferFeed";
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
      <OfferFeed
        offers={offers}
        grid
        loading={loading}
        page={page}
        hasMore={hasMore}
        onPageChange={onPageChange}
        emptyTitle="No deals right now"
        emptyMessage={loading ? "Loading deals..." : "No deals right now. Check back soon."}
        {...offerHandlers}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  title: { fontSize: 20, fontWeight: "800", color: colors.text },
  sub: { fontSize: 13, color: colors.muted, marginBottom: 4 },
});