import React from "react";
import { Text, View, StyleSheet } from "react-native";
import { OfferFeed, type OfferFeedHandlers, type OfferFeedOffer } from "../components/OfferFeed";
import { ProductFilters } from "../components/ProductFilters";
import { colors } from "../theme";

type ImperfectSaleScreenProps = {
  offers: OfferFeedOffer[];
  loading: boolean;
  page: number;
  hasMore: boolean;
  onPageChange: (page: number) => void;
  offerHandlers: OfferFeedHandlers;
};

export function ImperfectSaleScreen({
  offers,
  loading,
  page,
  hasMore,
  onPageChange,
  offerHandlers,
}: ImperfectSaleScreenProps) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Imperfect sale</Text>
      <Text style={styles.sub}>Clearance and short-dated — same quality, lower price.</Text>
      <ProductFilters offers={offers}>
        {(filtered) => (
          <OfferFeed
            offers={filtered}
            grid
            loading={loading}
            page={page}
            hasMore={hasMore}
            onPageChange={onPageChange}
            emptyTitle="Nothing on clearance"
            emptyMessage={loading ? "Loading…" : "No imperfect-sale items match these filters."}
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
});
