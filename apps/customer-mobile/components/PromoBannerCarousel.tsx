import React, { useEffect, useRef, useState } from "react";
import {
  Dimensions,
  Image,
  LayoutChangeEvent,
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

const GAP = 12;
/** Portrait flyer frame (width:height). AI posters are tall; landscape banners letterbox top/bottom. */
const POSTER_ASPECT = 3 / 4;

export function PromoBannerCarousel({
  banners,
  onPressBanner,
}: {
  banners: PromoBannerItem[];
  onPressBanner?: (banner: PromoBannerItem) => void;
}) {
  const scrollRef = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  const [trackWidth, setTrackWidth] = useState(0);
  const windowWidth = Dimensions.get("window").width;
  const windowHeight = Dimensions.get("window").height;
  const cardWidth = trackWidth > 0 ? trackWidth : Math.max(260, windowWidth - spacing.md * 4);
  // Fill width with a tall flyer frame; cap so home is not all poster on short phones.
  const naturalHeight = Math.round(cardWidth / POSTER_ASPECT);
  const cardHeight = Math.min(naturalHeight, Math.round(windowHeight * 0.52), 420);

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

  function onTrackLayout(e: LayoutChangeEvent) {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== trackWidth) setTrackWidth(w);
  }

  function onMomentumEnd(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const x = e.nativeEvent.contentOffset.x;
    const next = Math.round(x / (cardWidth + GAP));
    setIndex(Math.max(0, Math.min(banners.length - 1, next)));
  }

  return (
    <View style={styles.wrap} onLayout={onTrackLayout}>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled={false}
        decelerationRate="fast"
        snapToInterval={cardWidth + GAP}
        snapToAlignment="start"
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onMomentumEnd}
        contentContainerStyle={{ gap: GAP }}
      >
        {banners.map((banner) => {
          const caption = banner.storeName?.trim() || "";
          return (
            <Pressable
              key={banner.bannerId}
              onPress={() => onPressBanner?.(banner)}
              style={[styles.card, { width: cardWidth }]}
              accessibilityRole="button"
              accessibilityLabel={banner.title || banner.storeName || "Promo banner"}
            >
              <View style={[styles.imageFrame, { height: cardHeight }]}>
                <Image
                  source={{ uri: banner.imageUrl }}
                  style={styles.image}
                  resizeMode="contain"
                  accessibilityIgnoresInvertColors
                />
              </View>
              {caption ? (
                <View style={styles.caption}>
                  <Text style={styles.captionText} numberOfLines={1}>
                    {caption}
                  </Text>
                  {banner.title && banner.title.trim() !== caption ? (
                    <Text style={styles.captionSub} numberOfLines={1}>
                      {banner.title.trim()}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </Pressable>
          );
        })}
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
    marginBottom: 4,
    gap: 8,
    alignSelf: "stretch",
  },
  card: {
    borderRadius: radii.lg,
    overflow: "hidden",
    backgroundColor: "#0B1220",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  imageFrame: {
    width: "100%",
    backgroundColor: "#0B1220",
    alignItems: "center",
    justifyContent: "center",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  caption: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.chrome,
    gap: 2,
  },
  captionText: {
    color: colors.onChrome,
    fontWeight: "700",
    fontSize: 13,
  },
  captionSub: {
    color: "rgba(255,255,255,0.72)",
    fontWeight: "500",
    fontSize: 12,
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