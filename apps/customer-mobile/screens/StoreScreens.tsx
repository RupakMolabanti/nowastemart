import React from "react";
import { Text, View } from "react-native";
import { FeedHeader } from "../components/layout";
import { OfferFeed, type OfferFeedHandlers, type OfferFeedOffer } from "../components/OfferFeed";
import {
  ButtonRow,
  Card,
  EmptyState,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
} from "../components/ui";
import type { NormalizedStore } from "../lib/normalize";
import { colors, typography } from "../theme";

type StoreDetailsScreenProps = {
  store: NormalizedStore;
  onBrowseDeals: () => void;
  onBack: () => void;
};

export function StoreDetailsScreen({ store, onBrowseDeals, onBack }: StoreDetailsScreenProps) {
  return (
    <Card>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8, alignItems: "flex-start" }}>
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
      <ButtonRow>
        <PrimaryButton label="Browse deals" onPress={onBrowseDeals} />
        <SecondaryButton label="Back" onPress={onBack} />
      </ButtonRow>
    </Card>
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
