import React, { useEffect, useRef, useState } from "react";
import {
  Dimensions,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { colors, radii, spacing } from "../theme";

export type PromoBannerItem = {
  bannerId: string;
  storeId: string;
  storeName: string;
  imageUrl: string;
  title?: string;
  productIds: string[];
};

const GAP = 10;
const SIDE = spacing.md;

export function PromoBannerCarousel({
  banners,
  onPressBanner,
}: {
  banners: PromoBannerItem[];
  onPressBanner?: (banner: PromoBannerItem) => void;
}) {
  const scrollRef = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  const width = Dimensions.get("window").width;
  const cardWidth = Math.max(260, width - SIDE * 2);
  // Tall enough to read as a home hero (~16:9), capped for tablets
  const cardHeight = Math.round(Math.min(280, Math.max(210, cardWidth * (9 / 16))));

  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = setInterval(() => {
      setIndex((prev) => {
        const next = (prev + 1) % banners.length;
        scrollRef.current?.scrollTo({ x: next * (cardWidth + GAP), animated: true });
        return next;
      });
    }, 4200);
    return () => clearInterval(timer);
  }, [banners.length, cardWidth]);

  if (!banners.length) return null;

  function onMomentumEnd(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const x = e.nativeEvent.contentOffset.x;
    const next = Math.round(x / (cardWidth + GAP));
    setIndex(Math.max(0, Math.min(banners.length - 1, next)));
  }

  return (
    <View style={styles.wrap}>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled={false}
        decelerationRate="fast"
        snapToInterval={cardWidth + GAP}
        snapToAlignment="start"
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onMomentumEnd}
        contentContainerStyle={{ paddingHorizontal: 0, gap: GAP }}
      >
        {banners.map((banner) => (
          <Pressable
            key={banner.bannerId}
            onPress={() => onPressBanner?.(banner)}
            style={[styles.card, { width: cardWidth, height: cardHeight }]}
          >
            <Image source={{ uri: banner.imageUrl }} style={styles.image} resizeMode="cover" />
            {(banner.title || banner.storeName) ? (
              <View style={styles.caption}>
                <Text style={styles.captionText} numberOfLines={1}>
                  {banner.title || banner.storeName}
                </Text>
              </View>
            ) : null}
          </Pressable>
        ))}
      </ScrollView>
      {banners.length > 1 ? (
        <View style={styles.dots}>
          {banners.map((b, i) => (
            <View key={b.bannerId} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: 8,
    gap: 8,
  },
  card: {
    borderRadius: radii.lg,
    overflow: "hidden",
    backgroundColor: colors.bgMuted,
    borderWidth: 0,
  },
  image: {
    width: "100%",
    height: "100%",
  },
  caption: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  captionText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 15,
  },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.border,
  },
  dotActive: {
    backgroundColor: colors.primary,
    width: 16,
  },
});