import React from "react";
import { Pressable, Text, View, StyleSheet } from "react-native";
import { OfferFeed, type OfferFeedHandlers, type OfferFeedOffer } from "../components/OfferFeed";
import { ProductFilters } from "../components/ProductFilters";
import { APP_ONLY_OFFERS_NOTICE } from "../lib/copy";
import { colors, fonts } from "../theme";

type DealsScreenProps = {
  offers: OfferFeedOffer[];
  loading: boolean;
  page: number;
  hasMore: boolean;
  onPageChange: (page: number) => void;
  offerHandlers: OfferFeedHandlers;
  onBrowseHome?: () => void;
  onBrowseImperfect?: () => void;
  onSelectCategory?: (category: string) => void;
};

export function DealsScreen({
  offers,
  loading,
  page,
  hasMore,
  onPageChange,
  offerHandlers,
  onBrowseHome,
  onBrowseImperfect,
  onSelectCategory,
}: DealsScreenProps) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Deals near you</Text>
      <Text style={styles.sub}>Items stores have marked on discount right now.</Text>
      <Text style={styles.note}>{APP_ONLY_OFFERS_NOTICE}</Text>
      <ProductFilters offers={offers} loading={loading} onSelectCategory={onSelectCategory}>
        {(filtered) => {
          const filtersShrunk = offers.length > 0 && filtered.length === 0;
          return (
            <OfferFeed
              offers={filtered}
              grid
              loading={loading}
              page={page}
              hasMore={hasMore}
              onPageChange={onPageChange}
              emptyTitle={filtersShrunk ? "No deals match these filters" : "No deals nearby right now"}
              emptyMessage={
                filtersShrunk
                  ? "Try clearing filters to see every discounted item."
                  : "Stores haven't marked any discounted items yet. Browse Home or Imperfect Sale meanwhile."
              }
              emptyActionLabel={filtersShrunk ? undefined : onBrowseImperfect ? "Browse Imperfect Sale" : onBrowseHome ? "Back to Home" : undefined}
              onEmptyAction={filtersShrunk ? undefined : onBrowseImperfect ?? onBrowseHome}
              {...offerHandlers}
            />
          );
        }}
      </ProductFilters>
      {!loading && offers.length === 0 && onBrowseHome ? (
        <Pressable onPress={onBrowseHome} style={styles.secondaryLink} hitSlop={8}>
          <Text style={styles.secondaryLinkText}>Back to Home</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  title: { fontSize: 20, fontFamily: fonts.bold, color: colors.text },
  sub: { fontSize: 13, color: colors.muted, marginBottom: 4 },
  note: { fontSize: 12, color: "#475569", lineHeight: 17, marginBottom: 4, fontFamily: fonts.medium },
  secondaryLink: { alignSelf: "center", paddingVertical: 8 },
  secondaryLinkText: { fontSize: 13, fontFamily: fonts.semibold, color: colors.clearance },
});
