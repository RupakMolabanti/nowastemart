import React, { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { OfferFeed, type OfferFeedHandlers, type OfferFeedOffer } from "../components/OfferFeed";
import {
  Card,
  EmptyState,
  SectionTitle,
} from "../components/ui";
import { FeedHeader } from "../components/layout";
import type { NormalizedStore } from "../lib/normalize";
import { colors, radii, spacing, typography } from "../theme";

export type StoreTab = "products" | "deals" | "details";

type StoreDetailsScreenProps = {
  store: NormalizedStore;
  tab: StoreTab;
  onTabChange: (tab: StoreTab) => void;
  offers: OfferFeedOffer[];
  loading: boolean;
  page: number;
  hasMore: boolean;
  onPageChange: (page: number) => void;
  offerHandlers: OfferFeedHandlers;
};

export function StoreDetailsScreen({
  store,
  tab,
  onTabChange,
  offers,
  loading,
  page,
  hasMore,
  onPageChange,
  offerHandlers,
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

  return (
    <View style={styles.root}>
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

      {tab === "products" ? (
        <OfferFeed
          offers={offers}
          loading={loading}
          page={page}
          hasMore={hasMore}
          onPageChange={onPageChange}
          emptyTitle="Nothing in stock"
          emptyMessage="No products in stock at this store right now."
          {...offerHandlers}
        />
      ) : null}

      {tab === "deals" ? (
        <OfferFeed
          offers={dealOffers}
          loading={loading}
          page={page}
          hasMore={false}
          onPageChange={onPageChange}
          emptyTitle="No deals right now"
          emptyMessage="Check Products for the full catalog from this store."
          {...offerHandlers}
        />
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
          {store.distanceKm != null ? (
            <Text style={typography.caption}>{store.distanceKm.toFixed(1)} km away</Text>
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
}: StoreCatalogScreenProps) {
  return (
    <>
      <FeedHeader
        label="Store"
        title={storeName || "Store"}
        description={linkedOnly ? "Products promoted on this banner." : "In-stock products from this store."}
      />
      <OfferFeed
        offers={offers}
        loading={loading}
        page={page}
        hasMore={hasMore}
        onPageChange={onPageChange}
        emptyTitle="Nothing in stock"
        emptyMessage={
          linkedOnly
            ? "None of the promoted products are in stock right now."
            : "No products in stock at this store right now."
        }
        {...offerHandlers}
      />
    </>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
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
  detailsHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
    alignItems: "flex-start",
  },
});
