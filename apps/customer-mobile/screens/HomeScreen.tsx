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
import { HeaderAccountCart, HomeLogoLink } from "../components/layout";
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
  onOpenCategory: (name: string) => void;
  onFilterCategoriesChange?: (categories: string[]) => void;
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
  onCart,
  onAccount,
  cartCount = 0,
  cartActive = false,
  accountActive = false,
}: {
  search: string;
  onSubmitSearch: () => void;
  onScan: () => void;
  onHome?: () => void;
  onCart?: () => void;
  onAccount?: () => void;
  cartCount?: number;
  cartActive?: boolean;
  accountActive?: boolean;
}) {
  return (
    <View style={styles.searchRow}>
      {onHome ? <HomeLogoLink onPress={onHome} inline /> : null}
      <Pressable style={styles.searchBox} onPress={onSubmitSearch} accessibilityRole="button" accessibilityLabel="Search">
        <Ionicons name="search" size={18} color={colors.muted} />
        <Text style={[styles.searchPlaceholder, search ? styles.searchValue : null]} numberOfLines={1}>
          {search || "Search products"}
        </Text>
      </Pressable>
      <Pressable onPress={onScan} style={styles.scanBtn} accessibilityLabel="Scan barcode">
        <Ionicons name="scan-outline" size={20} color={colors.onChrome} />
      </Pressable>
      <HeaderAccountCart
        onCart={onCart}
        onAccount={onAccount}
        cartCount={cartCount}
        cartActive={cartActive}
        accountActive={accountActive}
      />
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
  onOpenCategory,
  onFilterCategoriesChange,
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
          offers={productPreview}
          loading={loading}
          onCategoriesChange={onFilterCategoriesChange}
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
    gap: 6,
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
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  searchPlaceholder: { flex: 1, color: colors.muted, fontSize: 14, fontWeight: "500" },
  searchValue: { color: colors.text, fontWeight: "600" },
  scanBtn: {
    backgroundColor: colors.chrome,
    borderRadius: radii.pill,
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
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
