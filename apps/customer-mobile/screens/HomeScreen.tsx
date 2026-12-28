import React, { useMemo } from "react";
import { Pressable, ScrollView, Text, View, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { CategoryGrid, type CategoryTileItem } from "../components/CategoryGrid";
import { DismissibleNotice } from "../components/DismissibleNotice";
import { PromoBannerCarousel, type PromoBannerItem } from "../components/PromoBannerCarousel";
import { OfferFeed, type OfferFeedHandlers, type OfferFeedOffer } from "../components/OfferFeed";
import { ProductFilters } from "../components/ProductFilters";
import { APP_ONLY_OFFERS_NOTICE } from "../lib/copy";
import { mergeAllCategories } from "../lib/categoryIcons";
import { GroupsHeaderButton, HomeLogoLink } from "../components/layout";
import { colors, radii, spacing } from "../theme";

export type HomeCategory = CategoryTileItem;

const HOME_CATEGORY_PREVIEW = 8;
/** Keep Home short — full catalogue only after Show all. */
const HOME_PRODUCT_PREVIEW = 8;

type HomeScreenProps = {
  search: string;
  banners: PromoBannerItem[];
  bannersLoading?: boolean;
  offers: OfferFeedOffer[];
  dealTeasers: OfferFeedOffer[];
  categories: HomeCategory[];
  loading: boolean;
  page: number;
  hasMore: boolean;
  /** When false, Home shows a short product preview only. */
  showAllProducts: boolean;
  onSearchChange: (text: string) => void;
  onSubmitSearch: () => void;
  onScan: () => void;
  onBannerPress: (banner: PromoBannerItem) => void;
  onOpenDeals: () => void;
  onOpenImperfect: () => void;
  onOpenBuyList: () => void;
  onOpenCategory: (name: string) => void;
  onViewAllCategories: () => void;
  onShowAllProducts: () => void;
  onPageChange: (page: number) => void;
  offerHandlers: OfferFeedHandlers;
  /** When true, search is rendered outside the scroll view (sticky). */
  hideSearch?: boolean;
};

/** Sticky home search — keep outside the main ScrollView. */
export function HomeSearchBar({
  search,
  onSubmitSearch,
  onScan,
  onHome,
  onGroups,
  groupsActive = false,
}: {
  search: string;
  onSubmitSearch: () => void;
  onScan: () => void;
  onHome?: () => void;
  onGroups?: () => void;
  groupsActive?: boolean;
}) {
  return (
    <View style={styles.searchRow}>
      {onHome ? <HomeLogoLink onPress={onHome} inline /> : null}
      <Pressable style={styles.searchBox} onPress={onSubmitSearch} accessibilityRole="button" accessibilityLabel="Search">
        <Ionicons name="search" size={18} color={colors.muted} />
        <Text style={[styles.searchPlaceholder, search ? styles.searchValue : null]} numberOfLines={1}>
          {search || 'Search "atta", milk, snacks...'}
        </Text>
      </Pressable>
      {onGroups ? <GroupsHeaderButton onPress={onGroups} active={groupsActive} /> : null}
      <Pressable onPress={onScan} style={styles.scanBtn} accessibilityLabel="Scan barcode">
        <Ionicons name="scan-outline" size={20} color={colors.onChrome} />
      </Pressable>
    </View>
  );
}

export function HomeScreen({
  search,
  banners,
  bannersLoading,
  offers,
  dealTeasers,
  categories,
  loading,
  page,
  hasMore,
  showAllProducts,
  onSubmitSearch,
  onScan,
  onBannerPress,
  onOpenDeals,
  onOpenImperfect,
  onOpenBuyList,
  onOpenCategory,
  onViewAllCategories,
  onShowAllProducts,
  onPageChange,
  offerHandlers,
  hideSearch = false,
}: HomeScreenProps) {
  // Same canonical departments as View all — never show raw/legacy Product.Category strings.
  const preview = useMemo(() => {
    const merged = mergeAllCategories(categories);
    const stocked = merged.filter((c) => c.offerCount > 0 && c.name !== "Other");
    if (stocked.length >= HOME_CATEGORY_PREVIEW) return stocked.slice(0, HOME_CATEGORY_PREVIEW);
    if (stocked.length > 0) return stocked;
    return merged.filter((c) => c.name !== "Other").slice(0, HOME_CATEGORY_PREVIEW);
  }, [categories]);

  const productPreview = showAllProducts ? offers : offers.slice(0, HOME_PRODUCT_PREVIEW);
  const canShowAllProducts =
    !showAllProducts && (offers.length > HOME_PRODUCT_PREVIEW || hasMore);

  return (
    <View style={styles.root}>
      {hideSearch ? null : (
        <HomeSearchBar search={search} onSubmitSearch={onSubmitSearch} onScan={onScan} />
      )}

      <DismissibleNotice text={APP_ONLY_OFFERS_NOTICE} storageKey="home-app-only" />

      <PromoBannerCarousel banners={banners} onPressBanner={onBannerPress} loading={bannersLoading} />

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

      <Pressable style={styles.listBtn} onPress={onOpenBuyList} accessibilityRole="button" accessibilityLabel="Open shopping list">
        <View style={[styles.quickIcon, styles.quickIconList]}>
          <Ionicons name="list" size={18} color={colors.primaryMuted} />
        </View>
        <View style={styles.quickCopy}>
          <Text style={styles.quickTitle}>Shopping list</Text>
          <Text style={styles.quickSub}>Plan what you need</Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.muted} />
      </Pressable>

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
        <View style={styles.sectionHead}>
          <Text style={styles.sectionTitle}>{showAllProducts ? "All products" : "Products"}</Text>
          {canShowAllProducts ? (
            <Pressable onPress={onShowAllProducts} hitSlop={8}>
              <Text style={styles.seeAll}>Show all</Text>
            </Pressable>
          ) : null}
        </View>
        <ProductFilters
          key={showAllProducts ? "home-filters-all" : "home-filters-preview"}
          offers={productPreview}
          loading={loading}
          onSelectCategory={onOpenCategory}
        >
          {(filtered) => (
            <OfferFeed
              offers={filtered}
              grid
              loading={loading}
              page={page}
              hasMore={showAllProducts ? hasMore : false}
              onPageChange={showAllProducts ? onPageChange : undefined}
              emptyTitle="No products yet"
              emptyMessage="No products match these filters."
              {...offerHandlers}
            />
          )}
        </ProductFilters>
        {canShowAllProducts ? (
          <Pressable style={styles.viewAllBtn} onPress={onShowAllProducts}>
            <Text style={styles.viewAllBtnText}>Show all products</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.clearance} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  searchRow: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    backgroundColor: colors.bg,
    paddingBottom: spacing.sm,
  },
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
  quickIconList: { backgroundColor: colors.primaryDim },
  listBtn: {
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
  quickCopy: { flex: 1, gap: 1 },
  quickTitle: { fontSize: 14, fontWeight: "700", color: colors.text },
  quickSub: { fontSize: 12, color: colors.muted, fontWeight: "500" },
  section: { gap: 12 },
  sectionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: colors.text, letterSpacing: -0.2 },
  seeAll: { color: colors.clearance, fontWeight: "600", fontSize: 13 },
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
