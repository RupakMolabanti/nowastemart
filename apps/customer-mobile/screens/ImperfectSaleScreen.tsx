import React from "react";
import { Text, View, StyleSheet } from "react-native";
import { OfferFeed, type OfferFeedHandlers, type OfferFeedOffer } from "../components/OfferFeed";
import { ProductFilters } from "../components/ProductFilters";
import { APP_ONLY_OFFERS_NOTICE } from "../lib/copy";
import { colors, fonts } from "../theme";

type ImperfectSaleScreenProps = {
  offers: OfferFeedOffer[];
  loading: boolean;
  page: number;
  hasMore: boolean;
  onPageChange: (page: number) => void;
  offerHandlers: OfferFeedHandlers;
  onSelectCategory?: (category: string) => void;
  watchingImperfectSale?: boolean;
  onToggleImperfectSaleWatch?: () => void;
};

export function ImperfectSaleScreen({
  offers,
  loading,
  page,
  hasMore,
  onPageChange,
  offerHandlers,
  onSelectCategory,
  watchingImperfectSale = false,
  onToggleImperfectSaleWatch,
}: ImperfectSaleScreenProps) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Imperfect sale</Text>
      <Text style={styles.sub}>Clearance and short-dated — same quality, lower price.</Text>
      <Text style={styles.note}>{APP_ONLY_OFFERS_NOTICE}</Text>
      <ProductFilters offers={offers} loading={loading} onSelectCategory={onSelectCategory}>
        {(filtered) => {
          const filtersShrunk = offers.length > 0 && filtered.length === 0;
          const showNotify = !loading && offers.length === 0 && !!onToggleImperfectSaleWatch;
          return (
            <OfferFeed
              offers={filtered}
              grid
              loading={loading}
              page={page}
              hasMore={hasMore}
              onPageChange={onPageChange}
              emptyTitle={filtersShrunk ? "No matches" : "Nothing on clearance"}
              emptyMessage={
                filtersShrunk
                  ? "No imperfect-sale items match these filters."
                  : showNotify
                    ? watchingImperfectSale
                      ? "You’re on the list. We’ll notify you when imperfect-sale items are added."
                      : "No imperfect-sale items right now. Tap Notify me and we’ll alert you when stores add some."
                    : "No imperfect-sale items match these filters."
              }
              emptyActionLabel={
                filtersShrunk
                  ? undefined
                  : showNotify
                    ? watchingImperfectSale
                      ? "Watching — tap to stop"
                      : "Notify me"
                    : undefined
              }
              onEmptyAction={filtersShrunk ? undefined : showNotify ? onToggleImperfectSaleWatch : undefined}
              {...offerHandlers}
            />
          );
        }}
      </ProductFilters>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  title: { fontSize: 20, fontFamily: fonts.bold, color: colors.text },
  sub: { fontSize: 13, color: colors.muted, marginBottom: 4 },
  note: { fontSize: 12, color: "#475569", lineHeight: 17, marginBottom: 4, fontFamily: fonts.medium },
});
