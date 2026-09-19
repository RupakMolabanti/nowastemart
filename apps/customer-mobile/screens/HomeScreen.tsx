import React from "react";
import { Image, Pressable, ScrollView, Text, View, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { PromoBannerCarousel, type PromoBannerItem } from "../components/PromoBannerCarousel";
import { OfferFeed, type OfferFeedHandlers, type OfferFeedOffer } from "../components/OfferFeed";
import { iconForCategory, shortCategoryLabel, tileToneForIndex } from "../lib/categoryIcons";
import { colors, radii, spacing } from "../theme";

export type HomeCategory = { name: string; offerCount: number; imageUrl?: string };

type HomeScreenProps = {
  search: string;
  banners: PromoBannerItem[];
  offers: OfferFeedOffer[];
  dealTeasers: OfferFeedOffer[];
  categories: HomeCategory[];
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
            {search || 'Search "atta", milk, snacks...'}
          </Text>
        </Pressable>
        <Pressable onPress={onScan} style={styles.scanBtn} accessibilityLabel="Scan barcode">
          <Ionicons name="scan-outline" size={20} color={colors.onChrome} />
        </Pressable>
      </View>

      <PromoBannerCarousel banners={banners} onPressBanner={onBannerPress} />

      {categories.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Shop by category</Text>
          <View style={styles.categoryGrid}>
            {categories.map((cat, index) => (
              <Pressable
                key={cat.name}
                style={styles.categoryTile}
                onPress={() => onOpenCategory(cat.name)}
                accessibilityRole="button"
                accessibilityLabel={cat.name}
              >
                <View style={[styles.categoryCard, { backgroundColor: tileToneForIndex(index) }]}>
                  {cat.imageUrl ? (
                    <Image source={{ uri: cat.imageUrl }} style={styles.categoryImage} resizeMode="contain" />
                  ) : (
                    <Ionicons name={iconForCategory(cat.name)} size={28} color={colors.chrome} />
                  )}
                </View>
                <Text style={styles.categoryLabel} numberOfLines={2}>
                  {shortCategoryLabel(cat.name)}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      <View style={styles.quickRow}>
        <Pressable style={[styles.quickTile, styles.quickDeals]} onPress={onOpenDeals}>
          <View style={[styles.quickIcon, styles.quickIconDeal]}>
            <Ionicons name="flash" size={18} color={colors.deal} />
          </View>
          <View style={styles.quickCopy}>
            <Text style={styles.quickTitle}>Deals</Text>
            <Text style={styles.quickSub}>Near you</Text>
          </View>
        </Pressable>
        <Pressable style={[styles.quickTile, styles.quickImperfect]} onPress={onOpenImperfect}>
          <View style={[styles.quickIcon, styles.quickIconImperfect]}>
            <Ionicons name="leaf" size={18} color={colors.clearance} />
          </View>
          <View style={styles.quickCopy}>
            <Text style={styles.quickTitle}>Imperfect</Text>
            <Text style={styles.quickSub}>Save more</Text>
          </View>
        </Pressable>
      </View>

      {dealTeasers.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Top deals</Text>
            <Pressable onPress={onOpenDeals}>
              <Text style={styles.seeAll}>see all</Text>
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
  searchRow: { flexDirection: "row", gap: 10, alignItems: "center" },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.bgInput,
    borderRadius: radii.pill,
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  searchPlaceholder: { flex: 1, color: colors.muted, fontSize: 14, fontWeight: "500" },
  searchValue: { color: colors.text, fontWeight: "600" },
  scanBtn: {
    backgroundColor: colors.chrome,
    borderRadius: radii.pill,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  categoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: -5,
  },
  categoryTile: {
    width: "25%",
    paddingHorizontal: 5,
    paddingBottom: 14,
    alignItems: "center",
  },
  categoryCard: {
    width: "100%",
    aspectRatio: 0.92,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    padding: 8,
    overflow: "hidden",
  },
  categoryImage: {
    width: "100%",
    height: "100%",
  },
  categoryLabel: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: "600",
    color: colors.text,
    textAlign: "center",
    lineHeight: 15,
    minHeight: 30,
    paddingHorizontal: 2,
  },
  quickRow: { flexDirection: "row", gap: 10 },
  quickTile: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 12,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  quickDeals: {},
  quickImperfect: {},
  quickIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  quickIconDeal: { backgroundColor: colors.dealDim },
  quickIconImperfect: { backgroundColor: colors.clearanceDim },
  quickCopy: { flex: 1, gap: 1 },
  quickTitle: { fontSize: 14, fontWeight: "700", color: colors.text },
  quickSub: { fontSize: 12, color: colors.muted, fontWeight: "500" },
  section: { gap: 12 },
  sectionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: colors.text, letterSpacing: -0.2 },
  seeAll: { color: colors.clearance, fontWeight: "600", fontSize: 13 },
  rail: { paddingRight: 8 },
});
