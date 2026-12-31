import React, { useMemo } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { OfferFeed, type OfferFeedHandlers, type OfferFeedOffer } from "../components/OfferFeed";
import { PromoBannerCarousel, type PromoBannerItem } from "../components/PromoBannerCarousel";
import { ProductFilters } from "../components/ProductFilters";
import {
  Card,
  EmptyState,
  SectionTitle,
} from "../components/ui";
import { type SearchSuggestion } from "../components/layout";
import type { NormalizedStore } from "../lib/normalize";
import { ScrollingNoticeBanner } from "../components/ScrollingNoticeBanner";
import { APP_ONLY_OFFERS_NOTICE, PRODUCT_NAME_VARIANCE_NOTICE } from "../lib/copy";
import { formatFixed } from "../lib/currency";
import { colors, radii, spacing, typography } from "../theme";

export type StoreTab = "products" | "deals" | "details";

type StoreDetailsScreenProps = {
  store: NormalizedStore;
  tab: StoreTab;
  onTabChange: (tab: StoreTab) => void;
  storeSearch: string;
  onStoreSearchChange: (text: string) => void;
  onSubmitStoreSearch: (term?: string) => void;
  suggestions?: SearchSuggestion[];
  onSelectSuggestion?: (item: SearchSuggestion) => void;
  offers: OfferFeedOffer[];
  loading: boolean;
  page: number;
  hasMore: boolean;
  onPageChange: (page: number) => void;
  offerHandlers: OfferFeedHandlers;
  activeCategory?: string | null;
  onCategoriesChange?: (categories: string[]) => void;
  onClearCategory?: () => void;
  banners?: PromoBannerItem[];
  onPressBanner?: (banner: PromoBannerItem) => void;
};

export function StoreDetailsScreen({
  store,
  tab,
  onTabChange,
  storeSearch,
  onStoreSearchChange,
  onSubmitStoreSearch,
  suggestions = [],
  onSelectSuggestion,
  offers,
  loading,
  page,
  hasMore,
  onPageChange,
  offerHandlers,
  activeCategory = null,
  onCategoriesChange,
  onClearCategory,
  banners = [],
  onPressBanner,
}: StoreDetailsScreenProps) {
  const dealOffers = useMemo(
    () => offers.filter((o) => (o.discountPercent ?? 0) > 0),
    [offers]
  );

  const tabs: { key: StoreTab; label: string }[] = [
    { key: "products", label: "Products" },
    { key: "deals", label: "Deals" },
    { key: "details", label: "Details" },
  ];

  const locationLine = [store.addressLine1, store.city].filter(Boolean).join(", ");
  const openColor =
    store.openStatus === "Open"
      ? "#15803D"
      : store.openStatus === "Closed"
        ? colors.error
        : colors.muted;

  return (
    <View style={styles.root}>
      <ScrollingNoticeBanner text={PRODUCT_NAME_VARIANCE_NOTICE} />
      <View style={styles.storeHero} accessibilityRole="header">
        <Text style={styles.storeHeroLabel}>You are shopping at</Text>
        <Text style={styles.storeHeroName} numberOfLines={2}>
          {store.name || "Store"}
        </Text>
        {locationLine ? (
          <Text style={styles.storeHeroMeta} numberOfLines={2}>
            {locationLine}
          </Text>
        ) : null}
        <View style={styles.storeHeroRow}>
          {store.openStatus ? (
            <Text style={[styles.storeHeroStatus, { color: openColor }]}>{store.openStatus}</Text>
          ) : null}
          {formatFixed(store.distanceKm, 1) ? (
            <Text style={styles.storeHeroMeta}>{formatFixed(store.distanceKm, 1)} km away</Text>
          ) : null}
        </View>
      </View>
      {banners.length > 0 ? (
        <View style={styles.posterSection}>
          <Text style={styles.posterTitle}>Posters</Text>
          <PromoBannerCarousel
            banners={banners}
            onPressBanner={onPressBanner}
            showStoreName={false}
          />
        </View>
      ) : null}
      <View style={styles.tabRow}>
        {tabs.map((t) => {
          const active = tab === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => onTabChange(t.key)}
              style={[styles.tabChip, active && styles.tabChipActive]}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {tab === "products" || tab === "deals" ? (
        <View style={styles.searchCol}>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={18} color={colors.muted} />
            <TextInput
              value={storeSearch}
              onChangeText={onStoreSearchChange}
              onSubmitEditing={() => onSubmitStoreSearch()}
              placeholder="Search products in this store"
              placeholderTextColor={colors.muted}
              returnKeyType="search"
              style={styles.searchInput}
            />
            {storeSearch ? (
              <Pressable
                onPress={() => {
                  onStoreSearchChange("");
                  onSubmitStoreSearch("");
                }}
                hitSlop={8}
                accessibilityLabel="Clear store search"
              >
                <Ionicons name="close-circle" size={18} color={colors.muted} />
              </Pressable>
            ) : null}
          </View>
          {storeSearch.trim() && suggestions.length > 0 ? (
            <View style={styles.suggestBox}>
              {suggestions.map((item) => (
                <Pressable
                  key={`${item.kind}-${item.id}`}
                  onPress={() => onSelectSuggestion?.(item)}
                  style={({ pressed }) => [styles.suggestRow, pressed && styles.suggestRowPressed]}
                >
                  <Text style={styles.suggestLabel} numberOfLines={1}>
                    {item.label}
                  </Text>
                  {item.subtitle ? (
                    <Text style={styles.suggestSub} numberOfLines={1}>
                      {item.subtitle}
                    </Text>
                  ) : null}
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      {tab === "products" ? (
        <ProductFilters
          key={`store-${store.storeId}-products-${activeCategory ?? "all"}`}
          offers={offers}
          activeCategory={activeCategory}
          onCategoriesChange={onCategoriesChange}
          onClearCategory={onClearCategory}
        >
          {(filtered) => (
            <OfferFeed
              offers={filtered}
              loading={loading}
              page={page}
              hasMore={hasMore}
              onPageChange={onPageChange}
              emptyTitle="Nothing in stock"
              emptyMessage={
                storeSearch.trim()
                  ? "No products match your search in this store."
                  : activeCategory
                    ? `No products in ${activeCategory} at this store.`
                    : "No products in stock at this store right now."
              }
              {...offerHandlers}
            />
          )}
        </ProductFilters>
      ) : null}

      {tab === "deals" ? (
        <>
          <Text style={{ ...typography.caption, color: colors.muted, marginBottom: 4 }}>
            {APP_ONLY_OFFERS_NOTICE}
          </Text>
        <ProductFilters
          key={`store-${store.storeId}-deals`}
          offers={dealOffers}
          activeCategory={activeCategory}
          onClearCategory={onClearCategory}
        >
          {(filtered) => (
            <OfferFeed
              offers={filtered}
              loading={loading}
              page={page}
              hasMore={false}
              onPageChange={onPageChange}
              emptyTitle="No deals right now"
              emptyMessage="Check Products for the full catalog from this store."
              {...offerHandlers}
            />
          )}
        </ProductFilters>
        </>
      ) : null}

      {tab === "details" ? (
        <Card>
          <View style={styles.detailsHead}>
            <SectionTitle>{store.name}</SectionTitle>
            <Text
              style={[
                typography.caption,
                {
                  fontWeight: "700",
                  color:
                    store.openStatus === "Open"
                      ? "#15803D"
                      : store.openStatus === "Closed"
                        ? colors.error
                        : colors.muted,
                },
              ]}
            >
              {store.openStatus ?? "Unknown"}
            </Text>
          </View>
          {store.description ? <Text style={typography.body}>{store.description}</Text> : null}
          <Text style={typography.body}>
            {[store.addressLine1, store.city, store.postalCode].filter(Boolean).join(", ") || "Address not listed"}
          </Text>
          {store.phoneNumber ? <Text style={typography.caption}>Phone: {store.phoneNumber}</Text> : null}
          {store.todayHours ? <Text style={typography.caption}>Today: {store.todayHours}</Text> : null}
          {formatFixed(store.distanceKm, 1) ? (
            <Text style={typography.caption}>{formatFixed(store.distanceKm, 1)} km away</Text>
          ) : null}
          <Text style={typography.caption}>
            Pickup {store.pickupEnabled ? "available" : "unavailable"}
            {store.storeDeliveryEnabled
              ? ` · Delivery within ${store.deliveryRadiusKm ?? "?"} km`
              : " · Store delivery not offered"}
          </Text>
          <SectionTitle>Opening hours</SectionTitle>
          {(store.weeklyHours ?? []).length === 0 ? (
            <EmptyState title="Hours not listed" hint="Hours not listed yet." />
          ) : (
            store.weeklyHours!.map((day) => (
              <Text key={day.day} style={typography.body}>
                {day.day}: {day.hoursLabel}
              </Text>
            ))
          )}
        </Card>
      ) : null}
    </View>
  );
}

type StoreCatalogScreenProps = {
  storeName: string;
  linkedOnly: boolean;
  offers: OfferFeedOffer[];
  loading: boolean;
  page: number;
  hasMore: boolean;
  onPageChange: (page: number) => void;
  offerHandlers: OfferFeedHandlers;
  activeCategory?: string | null;
  onCategoriesChange?: (categories: string[]) => void;
  onClearCategory?: () => void;
};

export function StoreCatalogScreen({
  storeName,
  linkedOnly,
  offers,
  loading,
  page,
  hasMore,
  onPageChange,
  offerHandlers,
  activeCategory = null,
  onCategoriesChange,
  onClearCategory,
}: StoreCatalogScreenProps) {
  return (
    <View style={styles.root}>
      <ScrollingNoticeBanner text={PRODUCT_NAME_VARIANCE_NOTICE} />
      <View style={styles.storeHero} accessibilityRole="header">
        <Text style={styles.storeHeroLabel}>You are shopping at</Text>
        <Text style={styles.storeHeroName} numberOfLines={2}>
          {storeName || "Store"}
        </Text>
        <Text style={styles.storeHeroMeta}>
          {linkedOnly ? "Products promoted on this banner." : "In-stock products from this store."}
        </Text>
      </View>
      <ProductFilters
        key={`store-catalog-${activeCategory ?? "all"}`}
        offers={offers}
        activeCategory={activeCategory}
        onCategoriesChange={onCategoriesChange}
        onClearCategory={onClearCategory}
      >
        {(filtered) => (
          <OfferFeed
            offers={filtered}
            loading={loading}
            page={page}
            hasMore={hasMore}
            onPageChange={onPageChange}
            emptyTitle="Nothing in stock"
            emptyMessage={
              linkedOnly
                ? "None of the promoted products are in stock right now."
                : activeCategory
                  ? `No products in ${activeCategory} at this store.`
                  : "No products match these filters."
            }
            {...offerHandlers}
          />
        )}
      </ProductFilters>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  posterSection: { gap: 8 },
  posterTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.text,
  },
  storeHero: {
    backgroundColor: colors.chrome,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    gap: 4,
  },
  storeHeroLabel: {
    color: "rgba(255,255,255,0.72)",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  storeHeroName: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.3,
    lineHeight: 26,
  },
  storeHeroMeta: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 13,
    lineHeight: 18,
  },
  storeHeroRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 10,
    marginTop: 4,
  },
  storeHeroStatus: {
    fontSize: 13,
    fontWeight: "700",
  },
  tabRow: { flexDirection: "row", gap: 8 },
  tabChip: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
    borderRadius: radii.pill,
    backgroundColor: colors.bgMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabChipActive: {
    backgroundColor: colors.primaryDim,
    borderColor: colors.borderAccent,
  },
  tabText: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: "700",
  },
  tabTextActive: {
    color: colors.primaryMuted,
  },
  searchRow: { flexDirection: "row", gap: 10 },
  searchCol: { gap: 6, zIndex: 2 },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.bgInput,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
    padding: 0,
  },
  suggestBox: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    backgroundColor: colors.bgMuted,
    overflow: "hidden",
  },
  suggestRow: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    gap: 2,
  },
  suggestRowPressed: {
    backgroundColor: colors.primaryDim,
  },
  suggestLabel: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
  suggestSub: {
    color: colors.muted,
    fontSize: 12,
  },
  detailsHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
    alignItems: "flex-start",
  },
});
