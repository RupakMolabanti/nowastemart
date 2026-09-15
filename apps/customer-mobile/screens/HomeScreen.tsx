import React from "react";
import { Text, View } from "react-native";
import { CatalogSearchBar, FeedHeader, type CatalogSearchMode } from "../components/layout";
import { PromoBannerCarousel, type PromoBannerItem } from "../components/PromoBannerCarousel";
import { OfferFeed, type OfferFeedHandlers, type OfferFeedOffer } from "../components/OfferFeed";
import { ButtonRow, PrimaryButton, SecondaryButton } from "../components/ui";
import { colors, radii, spacing, typography } from "../theme";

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
          paddingVertical: spacing.md,
          paddingHorizontal: spacing.md,
          borderRadius: radii.lg,
          backgroundColor: colors.dealDim,
          borderWidth: 1,
          borderColor: colors.dealBorder,
          gap: spacing.sm,
        }}
      >
        <Text style={{ ...typography.label, color: colors.deal }}>Deals near you</Text>
        <Text style={typography.section}>Save on what is selling today</Text>
        <Text style={typography.body}>Nearby supermarket specials — tap through before they sell out.</Text>
        <PrimaryButton label="Browse deals" onPress={onOpenDeals} />
      </View>
      <View
        style={{
          paddingVertical: spacing.md,
          paddingHorizontal: spacing.md,
          borderRadius: radii.lg,
          backgroundColor: colors.clearanceDim,
          borderWidth: 1,
          borderColor: colors.clearanceBorder,
          gap: spacing.sm,
        }}
      >
        <Text style={{ ...typography.label, color: colors.clearance }}>For you</Text>
        <Text style={typography.section}>Imperfect sale</Text>
        <Text style={typography.body}>Clearance and short-dated picks — same quality, lower price.</Text>
        <ButtonRow>
          <SecondaryButton label="Browse imperfect sale" onPress={onOpenImperfect} />
        </ButtonRow>
      </View>
      <FeedHeader label="Catalog" title="Browse all products" description="Fresh picks from stores near you." />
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