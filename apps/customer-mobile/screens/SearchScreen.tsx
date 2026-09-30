import React from "react";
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
  onModeChange: (mode: CatalogSearchMode) => void;
  onSearchChange: (text: string) => void;
  onStoreSearchChange: (text: string) => void;
  onSubmitSearch: () => void;
  onScan: () => void;
  onSelectSuggestion: (item: SearchSuggestion) => void;
  onOpenStore: (storeId: string) => void;
  onPageChange: (page: number) => void;
  offerHandlers: OfferFeedHandlers;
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
  onModeChange,
  onSearchChange,
  onStoreSearchChange,
  onSubmitSearch,
  onScan,
  onSelectSuggestion,
  onOpenStore,
  onPageChange,
  offerHandlers,
}: SearchScreenProps) {
  const stores = storeSearchResults.length > 0 ? storeSearchResults : nearbyStores;
  const browsingCategory = Boolean(activeCategory && activeCategory.trim());
  const showProductResults = searchOffers.length > 0 || loading || browsingCategory;

  return (
    <>
      <CatalogSearchBar
        mode={searchMode}
        onModeChange={onModeChange}
        value={searchMode === "stores" ? storeSearch : search}
        onChangeText={searchMode === "stores" ? onStoreSearchChange : onSearchChange}
        onSubmit={onSubmitSearch}
        onScan={onScan}
        suggestions={suggestions}
        onSelectSuggestion={onSelectSuggestion}
      />
      {searchMode === "products" ? (
        <>
          {showProductResults ? (
            <>
              <FeedHeader
                label={browsingCategory ? "Category" : "Results"}
                title={browsingCategory ? activeCategory!.trim() : "Matching products"}
              />
              <ProductFilters offers={searchOffers} key={activeCategory ?? "search"}>
                {(filtered) => (
                  <OfferFeed
                    offers={filtered}
                    loading={loading}
                    page={page}
                    hasMore={hasMore}
                    onPageChange={onPageChange}
                    emptyTitle={loading ? "Loading" : "No products"}
                    emptyMessage={
                      loading
                        ? "Loading products…"
                        : browsingCategory
                          ? `No in-stock products in ${activeCategory}.`
                          : "No products match these filters."
                    }
                    {...offerHandlers}
                  />
                )}
              </ProductFilters>
            </>
          ) : (
            <EmptyState title="Find products" hint="Search products by name, or tap Scan." />
          )}
        </>
      ) : (
        <>
          {stores.length > 0 ? (
            stores.map((store) => (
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
            ))
          ) : (
            <EmptyState title="Find stores" hint="Search stores by name or suburb." />
          )}
        </>
      )}
    </>
  );
}