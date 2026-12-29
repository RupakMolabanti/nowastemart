import React from "react";
import { Pressable, Text, View, StyleSheet } from "react-native";
import {
  CatalogSearchBar,
  FeedHeader,
  type CatalogSearchMode,
  type SearchSuggestion,
} from "../components/layout";
import { OfferFeed, type OfferFeedHandlers, type OfferFeedOffer } from "../components/OfferFeed";
import { ProductFilters } from "../components/ProductFilters";
import { EmptyState, StoreCard } from "../components/ui";
import type { NormalizedStore } from "../lib/normalize";
import { colors, radii, spacing } from "../theme";

type SearchScreenProps = {
  searchMode: CatalogSearchMode;
  search: string;
  storeSearch: string;
  searchOffers: OfferFeedOffer[];
  loading: boolean;
  page: number;
  hasMore: boolean;
  /** When set, results are from category browse (not free-text search). */
  activeCategory?: string | null;
  storeSearchResults: NormalizedStore[];
  nearbyStores: NormalizedStore[];
  suggestions: SearchSuggestion[];
  recentSearches?: string[];
  /** Focus the search field when opening Search (e.g. from Home). */
  autoFocusSearch?: boolean;
  /** Search controls are rendered above the scroll view so they stay visible. */
  hideSearchBar?: boolean;
  onModeChange: (mode: CatalogSearchMode) => void;
  onSearchChange: (text: string) => void;
  onStoreSearchChange: (text: string) => void;
  onSubmitSearch: () => void;
  onScan: () => void;
  onSelectSuggestion: (item: SearchSuggestion) => void;
  onRecentSearchPress?: (term: string) => void;
  onClearRecentSearches?: () => void;
  onOpenStore: (storeId: string) => void;
  onPageChange: (page: number) => void;
  offerHandlers: OfferFeedHandlers;
  onCategoriesChange?: (categories: string[]) => void;
  onClearCategory?: () => void;
};

export function SearchScreen({
  searchMode,
  search,
  storeSearch,
  searchOffers,
  loading,
  page,
  hasMore,
  activeCategory,
  storeSearchResults,
  nearbyStores,
  suggestions,
  recentSearches = [],
  autoFocusSearch = false,
  hideSearchBar = false,
  onModeChange,
  onSearchChange,
  onStoreSearchChange,
  onSubmitSearch,
  onScan,
  onSelectSuggestion,
  onRecentSearchPress,
  onClearRecentSearches,
  onOpenStore,
  onPageChange,
  offerHandlers,
  onCategoriesChange,
  onClearCategory,
}: SearchScreenProps) {
  const hasQuery = Boolean((searchMode === "products" ? search : storeSearch).trim());
  const showingSearchHits = hasQuery && storeSearchResults.length > 0;
  const stores = showingSearchHits ? storeSearchResults : nearbyStores;
  const browsingCategory = Boolean(activeCategory && activeCategory.trim());
  const showProductResults = searchOffers.length > 0 || loading || browsingCategory || hasQuery;

  return (
    <>
      {hideSearchBar ? null : (
        <CatalogSearchBar
          mode={searchMode}
          onModeChange={onModeChange}
          value={searchMode === "stores" ? storeSearch : search}
          onChangeText={searchMode === "stores" ? onStoreSearchChange : onSearchChange}
          onSubmit={onSubmitSearch}
          onScan={onScan}
          suggestions={suggestions}
          onSelectSuggestion={onSelectSuggestion}
          autoFocus={autoFocusSearch}
        />
      )}
      {searchMode === "products" ? (
        <>
          {showProductResults ? (
            <>
              <FeedHeader
                label={browsingCategory ? "Category" : "Results"}
                title={browsingCategory ? activeCategory!.trim() : hasQuery ? `Results for "${search.trim()}"` : "Matching products"}
              />
              <ProductFilters
                offers={searchOffers}
                loading={loading}
                activeCategory={browsingCategory ? activeCategory : null}
                onCategoriesChange={onCategoriesChange}
                onClearCategory={onClearCategory}
                key={activeCategory ?? "search"}
              >
                {(filtered) => (
                  <OfferFeed
                    offers={filtered}
                    loading={loading}
                    page={page}
                    hasMore={hasMore}
                    onPageChange={onPageChange}
                    emptyTitle={loading ? "Loading" : "No products found"}
                    emptyMessage={
                      loading
                        ? "Loading products…"
                        : browsingCategory
                          ? `No in-stock products in ${activeCategory}.`
                          : hasQuery
                            ? `No matches for "${search.trim()}". Try another spelling or browse categories.`
                            : "No products match these filters."
                    }
                    {...offerHandlers}
                  />
                )}
              </ProductFilters>
            </>
          ) : (
            <View style={styles.idle}>
              <EmptyState title="Find products" hint='Try "toor dal", milk, or atta — or tap Scan.' />
              {recentSearches.length > 0 ? (
                <View style={styles.recentWrap}>
                  <View style={styles.recentHead}>
                    <Text style={styles.recentTitle}>Recent searches</Text>
                    {onClearRecentSearches ? (
                      <Pressable onPress={onClearRecentSearches} hitSlop={8}>
                        <Text style={styles.recentClear}>Clear</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <View style={styles.recentChips}>
                    {recentSearches.map((term) => (
                      <Pressable
                        key={term}
                        style={styles.chip}
                        onPress={() => onRecentSearchPress?.(term)}
                        accessibilityRole="button"
                        accessibilityLabel={`Search ${term}`}
                      >
                        <Text style={styles.chipText}>{term}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : null}
            </View>
          )}
        </>
      ) : (
        <>
          {stores.length > 0 ? (
            <View style={styles.storeList}>
              <FeedHeader
                label={showingSearchHits ? "Results" : "Suggested"}
                title={
                  showingSearchHits
                    ? `Stores matching "${storeSearch.trim()}"`
                    : "Stores near you"
                }
              />
              {stores.map((store) => (
                <StoreCard
                  key={store.storeId}
                  name={store.name}
                  city={store.city}
                  address={store.addressLine1}
                  distanceKm={store.distanceKm}
                  openStatus={store.openStatus}
                  todayHours={store.todayHours}
                  onPress={() => onOpenStore(store.storeId)}
                />
              ))}
            </View>
          ) : (
            <EmptyState
              title={
                loading
                  ? "Finding stores"
                  : hasQuery && storeSearchResults.length === 0
                    ? "No stores found"
                    : "Find stores"
              }
              hint={
                loading
                  ? "Loading nearby stores…"
                  : hasQuery && storeSearchResults.length === 0
                    ? `No stores match "${storeSearch.trim()}".`
                    : "Search by suburb or store name — suggestions appear as stores load."
              }
            />
          )}
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  idle: { gap: spacing.md },
  storeList: { gap: spacing.sm },
  recentWrap: { gap: 10 },
  recentHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  recentTitle: { fontSize: 14, fontWeight: "700", color: colors.text },
  recentClear: { fontSize: 13, fontWeight: "600", color: colors.clearance },
  recentChips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    backgroundColor: colors.bgInput,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.textSoft },
});
