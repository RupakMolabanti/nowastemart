import React, { useMemo } from "react";
import { Pressable, ScrollView, Text, View, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { CategoryGrid, type CategoryTileItem } from "../components/CategoryGrid";
import { PromoBannerCarousel, type PromoBannerItem } from "../components/PromoBannerCarousel";
import { OfferFeed, type OfferFeedHandlers, type OfferFeedOffer } from "../components/OfferFeed";
import { ProductFilters } from "../components/ProductFilters";
import { ScrollingNoticeBanner } from "../components/ScrollingNoticeBanner";
import { APP_ONLY_OFFERS_NOTICE } from "../lib/copy";
import { mergeAllCategories } from "../lib/categoryIcons";
import { colors, radii, spacing } from "../theme";

export type HomeCategory = CategoryTileItem;

const HOME_CATEGORY_PREVIEW = 8;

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
  onAccount: () => void;
  onBannerPress: (banner: PromoBannerItem) => void;
  onOpenDeals: () => void;
  onOpenImperfect: () => void;
  onOpenCategory: (name: string) => void;
  onViewAllCategories: () => void;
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
  onAccount,
  onBannerPress,
  onOpenDeals,
  onOpenImperfect,
  onOpenCategory,
  onViewAllCategories,
  onPageChange,
  offerHandlers,
}: HomeScreenProps) {
  // Same canonical departments as View all — never show raw/legacy Product.Category strings.
  const preview = useMemo(() => {
    const merged = mergeAllCategories(categories);
    const stocked = merged.filter((c) => c.offerCount > 0 && c.name !== "Other");
    if (stocked.length >= HOME_CATEGORY_PREVIEW) return stocked.slice(0, HOME_CATEGORY_PREVIEW);
    if (stocked.length > 0) return stocked;
    return merged.filter((c) => c.name !== "Other").slice(0, HOME_CATEGORY_PREVIEW);
  }, [categories]);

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
        <Pressable onPress={onAccount} style={styles.accountBtn} accessibilityLabel="Account">
          <Ionicons name="person-outline" size={20} color={colors.onChrome} />
        </Pressable>
      </View>

      <ScrollingNoticeBanner text={APP_ONLY_OFFERS_NOTICE} />

      <PromoBannerCarousel banners={banners} onPressBanner={onBannerPress} />

      {preview.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Shop by category</Text>
            <Pressable onPress={onViewAllCategories} hitSlop={8}>
              <Text style={styles.seeAll}>View all</Text>
            </Pressable>
          </View>
          <CategoryGrid categories={preview} onOpenCategory={onOpenCategory} />
          <Pressable style={styles.viewAllBtn} onPress={onViewAllCategories}>
            <Text style={styles.viewAllBtnText}>View all categories</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.clearance} />
          </Pressable>
        </View>
      ) : (
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Shop by category</Text>
            <Pressable onPress={onViewAllCategories} hitSlop={8}>
              <Text style={styles.seeAll}>View all</Text>
            </Pressable>
          </View>
          <Pressable style={styles.viewAllBtn} onPress={onViewAllCategories}>
            <Text style={styles.viewAllBtnText}>View all categories</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.clearance} />
          </Pressable>
        </View>
      )}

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
          <Text style={styles.offerNote}>{APP_ONLY_OFFERS_NOTICE}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
            <OfferFeed offers={dealTeasers} grid={false} compact loading={false} showPager={false} {...offerHandlers} />
          </ScrollView>
        </View>
      ) : null}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>All products</Text>
        <ProductFilters offers={offers}>
          {(filtered) => (
            <OfferFeed
              offers={filtered}
              grid
              loading={loading}
              page={page}
              hasMore={hasMore}
              onPageChange={onPageChange}
              emptyTitle="No products yet"
              emptyMessage={loading ? "Loading products..." : "No products match these filters."}
              {...offerHandlers}
            />
          )}
        </ProductFilters>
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
  accountBtn: {
    backgroundColor: colors.chrome,
    borderRadius: radii.pill,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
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
  offerNote: { fontSize: 12, color: colors.muted, lineHeight: 16, marginBottom: 6 },
  viewAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgInput,
  },
  viewAllBtnText: { fontSize: 13, fontWeight: "700", color: colors.clearance },
  rail: { paddingRight: 8 },
});
