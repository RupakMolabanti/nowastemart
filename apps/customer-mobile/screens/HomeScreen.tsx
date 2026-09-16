import React from "react";
import { Pressable, ScrollView, Text, View, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { PromoBannerCarousel, type PromoBannerItem } from "../components/PromoBannerCarousel";
import { OfferFeed, type OfferFeedHandlers, type OfferFeedOffer } from "../components/OfferFeed";
import { CategoryChip } from "../components/ui";
import { colors, radii, spacing } from "../theme";

type HomeScreenProps = {
  search: string;
  banners: PromoBannerItem[];
  offers: OfferFeedOffer[];
  dealTeasers: OfferFeedOffer[];
  categories: { name: string; offerCount: number }[];
  loading: boolean;
  page: number;
  hasMore: boolean;
  onSearchChange: (text: string) => void;
  onSubmitSearch: () => void;
  onScan: () => void;
  onBannerPress: (banner: PromoBannerItem) => void;
  onOpenDeals: () => void;
  onOpenImperfect: () => void;
  onOpenCategory: (name: string) => void;
  onPageChange: (page: number) => void;
  offerHandlers: OfferFeedHandlers;
};

export function HomeScreen({
  search,
  banners,
  offers,
  dealTeasers,
  categories,
  loading,
  page,
  hasMore,
  onSubmitSearch,
  onScan,
  onBannerPress,
  onOpenDeals,
  onOpenImperfect,
  onOpenCategory,
  onPageChange,
  offerHandlers,
}: HomeScreenProps) {
  return (
    <View style={styles.root}>
      <View style={styles.searchRow}>
        <Pressable style={styles.searchBox} onPress={onSubmitSearch}>
          <Ionicons name="search" size={18} color={colors.muted} />
          <Text style={[styles.searchPlaceholder, search ? styles.searchValue : null]} numberOfLines={1}>
            {search || "Search for atta, milk, snacks..."}
          </Text>
        </Pressable>
        <Pressable onPress={onScan} style={styles.scanBtn} accessibilityLabel="Scan barcode">
          <Ionicons name="scan-outline" size={22} color={colors.onPrimary} />
        </Pressable>
      </View>

      {categories.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {categories.slice(0, 12).map((cat) => (
            <CategoryChip
              key={cat.name}
              label={cat.name}
              count={cat.offerCount}
              onPress={() => onOpenCategory(cat.name)}
            />
          ))}
        </ScrollView>
      ) : null}

      <PromoBannerCarousel banners={banners} onPressBanner={onBannerPress} />

      <View style={styles.quickRow}>
        <Pressable style={[styles.quickTile, styles.quickDeals]} onPress={onOpenDeals}>
          <Ionicons name="flash" size={22} color={colors.deal} />
          <Text style={styles.quickTitle}>Deals</Text>
          <Text style={styles.quickSub}>Near you</Text>
        </Pressable>
        <Pressable style={[styles.quickTile, styles.quickImperfect]} onPress={onOpenImperfect}>
          <Ionicons name="leaf" size={22} color={colors.clearance} />
          <Text style={styles.quickTitle}>Imperfect</Text>
          <Text style={styles.quickSub}>Save more</Text>
        </Pressable>
      </View>

      {dealTeasers.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Top deals</Text>
            <Pressable onPress={onOpenDeals}>
              <Text style={styles.seeAll}>See all</Text>
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
            <OfferFeed offers={dealTeasers} grid={false} compact loading={false} showPager={false} {...offerHandlers} />
          </ScrollView>
        </View>
      ) : null}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>All products</Text>
        <OfferFeed
          offers={offers}
          grid
          loading={loading}
          page={page}
          hasMore={hasMore}
          onPageChange={onPageChange}
          emptyTitle="No products yet"
          emptyMessage={loading ? "Loading products..." : "No products in stock right now. Check back soon."}
          {...offerHandlers}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  searchRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  searchPlaceholder: { flex: 1, color: colors.muted, fontSize: 14 },
  searchValue: { color: colors.text },
  scanBtn: {
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  chipRow: { gap: 0, paddingRight: 8 },
  quickRow: { flexDirection: "row", gap: 10 },
  quickTile: {
    flex: 1,
    borderRadius: radii.md,
    padding: 12,
    gap: 2,
    borderWidth: 1,
  },
  quickDeals: { backgroundColor: colors.dealDim, borderColor: colors.dealBorder },
  quickImperfect: { backgroundColor: colors.clearanceDim, borderColor: colors.clearanceBorder },
  quickTitle: { fontSize: 15, fontWeight: "800", color: colors.text, marginTop: 4 },
  quickSub: { fontSize: 12, color: colors.muted },
  section: { gap: 10 },
  sectionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { fontSize: 18, fontWeight: "800", color: colors.text },
  seeAll: { color: colors.primary, fontWeight: "700", fontSize: 13 },
  rail: { paddingRight: 8 },
});