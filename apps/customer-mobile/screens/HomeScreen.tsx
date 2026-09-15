import React from "react";
import { Text, View } from "react-native";
import { CatalogSearchBar, FeedHeader, type CatalogSearchMode } from "../components/layout";
import { PromoBannerCarousel, type PromoBannerItem } from "../components/PromoBannerCarousel";
import { OfferFeed, type OfferFeedHandlers, type OfferFeedOffer } from "../components/OfferFeed";
import { ButtonRow, SecondaryButton } from "../components/ui";
import { colors, typography } from "../theme";

type HomeScreenProps = {
  searchMode: CatalogSearchMode;
  search: string;
  storeSearch: string;
  banners: PromoBannerItem[];
  offers: OfferFeedOffer[];
  loading: boolean;
  hasMore: boolean;
  onModeChange: (mode: CatalogSearchMode) => void;
  onSearchChange: (text: string) => void;
  onStoreSearchChange: (text: string) => void;
  onSubmitSearch: () => void;
  onScan: () => void;
  onBannerPress: (banner: PromoBannerItem) => void;
  onOpenDeals: () => void;
  onOpenImperfect: () => void;
  onLoadMore: () => void;
  offerHandlers: OfferFeedHandlers;
};

export function HomeScreen({
  searchMode,
  search,
  storeSearch,
  banners,
  offers,
  loading,
  hasMore,
  onModeChange,
  onSearchChange,
  onStoreSearchChange,
  onSubmitSearch,
  onScan,
  onBannerPress,
  onOpenDeals,
  onOpenImperfect,
  onLoadMore,
  offerHandlers,
}: HomeScreenProps) {
  return (
    <>
      <CatalogSearchBar
        mode={searchMode}
        onModeChange={onModeChange}
        value={searchMode === "stores" ? storeSearch : search}
        onChangeText={searchMode === "stores" ? onStoreSearchChange : onSearchChange}
        onSubmit={onSubmitSearch}
        onScan={onScan}
      />
      <PromoBannerCarousel banners={banners} onPressBanner={onBannerPress} />
      <View
        style={{
          marginHorizontal: -4,
          marginBottom: 4,
          paddingVertical: 12,
          paddingHorizontal: 12,
          borderRadius: 12,
          backgroundColor: colors.dealDim,
          borderWidth: 1,
          borderColor: colors.dealBorder,
          gap: 8,
        }}
      >
        <Text style={typography.label}>Deals near you</Text>
        <Text style={typography.body}>Products on sale right now at supermarkets nearby.</Text>
        <SecondaryButton label="Browse deals" onPress={onOpenDeals} />
      </View>
      <FeedHeader label="For you" title="Imperfect sale" description="Clearance and short-dated picks — same quality, lower price." />
      <ButtonRow>
        <SecondaryButton label="Browse imperfect sale" onPress={onOpenImperfect} />
      </ButtonRow>
      <FeedHeader label="Catalog" title="All products" />
      <OfferFeed
        offers={offers}
        loading={loading}
        hasMore={hasMore}
        onLoadMore={onLoadMore}
        emptyTitle="No products yet"
        emptyMessage={loading ? "Loading products…" : "No products in stock right now. Check back soon."}
        {...offerHandlers}
      />
    </>
  );
}
