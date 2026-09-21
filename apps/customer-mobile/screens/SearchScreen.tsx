import React from "react";
import { View } from "react-native";
import {
  CatalogSearchBar,
  FeedHeader,
  type CatalogSearchMode,
  type SearchSuggestion,
} from "../components/layout";
import { OfferFeed, type OfferFeedHandlers, type OfferFeedOffer } from "../components/OfferFeed";
import { shortCategoryLabel } from "../lib/categoryIcons";
import { CategoryChip, EmptyState, SecondaryButton, StoreCard } from "../components/ui";
import type { NormalizedStore } from "../lib/normalize";

type SearchScreenProps = {
  searchMode: CatalogSearchMode;
  search: string;
  storeSearch: string;
  categories: { name: string; offerCount: number }[];
  selectedCategory: string | null;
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
  onBrowseCategory: (name: string) => void;
  onClearCategory: () => void;
  onOpenStore: (storeId: string) => void;
  onPageChange: (page: number) => void;
  offerHandlers: OfferFeedHandlers;
};

export function SearchScreen({
  searchMode,
  search,
  storeSearch,
  categories,
  selectedCategory,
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
  onBrowseCategory,
  onClearCategory,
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
          {categories.length > 0 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
              {categories.map((cat) => (
                <CategoryChip
                  key={cat.name}
                  label={shortCategoryLabel(cat.name)}
                  count={cat.offerCount}
                  active={selectedCategory === cat.name}
                  onPress={() => onBrowseCategory(cat.name)}
                />
              ))}
            </View>
          ) : null}
          {selectedCategory ? (
            <SecondaryButton
              label={`Clear "${shortCategoryLabel(selectedCategory)}"`}
              onPress={onClearCategory}
            />
          ) : null}
          {searchOffers.length > 0 || loading || selectedCategory ? (
            <>
              <FeedHeader label="Results" title="Matching products" />
              <OfferFeed
                offers={searchOffers}
                loading={loading}
                page={page}
                hasMore={hasMore}
                onPageChange={onPageChange}
                emptyTitle="No matches"
                emptyMessage="Search by name, category, or EAN barcode."
                {...offerHandlers}
              />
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
