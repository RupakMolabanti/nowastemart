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
          {searchOffers.length > 0 || loading ? (
            <>
              <FeedHeader label="Results" title="Matching products" />
              <ProductFilters offers={searchOffers}>
                {(filtered) => (
                  <OfferFeed
                    offers={filtered}
                    loading={loading}
                    page={page}
                    hasMore={hasMore}
                    onPageChange={onPageChange}
                    emptyTitle="No matches"
                    emptyMessage="No products match these filters."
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
