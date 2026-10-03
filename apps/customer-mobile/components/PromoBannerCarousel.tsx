import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Dimensions,
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Image } from "expo-image";
import { CUSTOMER_BRAND_LOGO } from "../lib/brand";
import { SkeletonBlock } from "./Skeleton";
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
/** Wide hero — fills the card edge-to-edge on phone and desktop web. */
const HERO_ASPECT = 16 / 9;

export function PromoBannerCarousel({
  banners,
  onPressBanner,
  loading,
}: {
  banners: PromoBannerItem[];
  onPressBanner?: (banner: PromoBannerItem) => void;
  /** Show a hero skeleton while banners are still fetching. */
  loading?: boolean;
}) {
  const scrollRef = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  const [trackWidth, setTrackWidth] = useState(0);
  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});
  const [loadedIds, setLoadedIds] = useState<Record<string, boolean>>({});
  const windowWidth = Dimensions.get("window").width;
  const cardWidth = trackWidth > 0 ? trackWidth : Math.max(260, Math.min(windowWidth, 430) - spacing.md * 4);
  const cardHeight = Math.round(cardWidth / HERO_ASPECT);

  const visible = useMemo(
    () => banners.filter((b) => Boolean(b.imageUrl?.trim()) && !failedIds[b.bannerId]),
    [banners, failedIds]
  );

  useEffect(() => {
    if (visible.length <= 1) return;
    const timer = setInterval(() => {
      setIndex((prev) => {
        const next = (prev + 1) % visible.length;
        scrollRef.current?.scrollTo({ x: next * (cardWidth + GAP), animated: true });
        return next;
      });
    }, 4200);
    return () => clearInterval(timer);
  }, [visible.length, cardWidth]);

  function onTrackLayout(e: LayoutChangeEvent) {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== trackWidth) setTrackWidth(w);
  }

  function onMomentumEnd(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const x = e.nativeEvent.contentOffset.x;
    const next = Math.round(x / (cardWidth + GAP));
    setIndex(Math.max(0, Math.min(visible.length - 1, next)));
  }

  if (!visible.length) {
    if (loading) {
      return (
        <View style={styles.wrap} onLayout={onTrackLayout}>
          <View style={[styles.card, { width: cardWidth }]}>
            <SkeletonBlock style={{ width: "100%", height: cardHeight }} radius={radii.lg} />
          </View>
        </View>
      );
    }
    return null;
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
        {visible.map((banner) => {
          const caption = banner.storeName?.trim() || "";
          const failed = failedIds[banner.bannerId];
          const loaded = loadedIds[banner.bannerId];
          return (
            <Pressable
              key={banner.bannerId}
              onPress={() => onPressBanner?.(banner)}
              style={[styles.card, { width: cardWidth }]}
              accessibilityRole="button"
              accessibilityLabel={banner.title || banner.storeName || "Promo banner"}
            >
              <View style={[styles.imageFrame, { height: cardHeight }]}>
                {failed ? (
                  <View style={styles.fallback}>
                    <Image source={CUSTOMER_BRAND_LOGO} style={styles.fallbackLogo} contentFit="contain" />
                  </View>
                ) : (
                  <>
                    {!loaded ? (
                      <SkeletonBlock style={StyleSheet.absoluteFillObject} radius={0} />
                    ) : null}
                    <Image
                      source={{ uri: banner.imageUrl }}
                      style={[styles.image, !loaded && styles.imageHidden]}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                      recyclingKey={banner.imageUrl}
                      transition={0}
                      onLoad={() => setLoadedIds((prev) => ({ ...prev, [banner.bannerId]: true }))}
                      onError={() => setFailedIds((prev) => ({ ...prev, [banner.bannerId]: true }))}
                    />
                  </>
                )}
                {(caption || banner.title) && !failed && loaded ? (
                  <View style={styles.overlay}>
                    {caption ? (
                      <Text style={styles.overlayTitle} numberOfLines={1}>
                        {caption}
                      </Text>
                    ) : null}
                    {banner.title && banner.title.trim() !== caption ? (
                      <Text style={styles.overlaySub} numberOfLines={1}>
                        {banner.title.trim()}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
      {visible.length > 1 ? (
        <View style={styles.dots}>
          {visible.map((b, i) => (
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
    backgroundColor: colors.bgMuted,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  imageFrame: {
    width: "100%",
    backgroundColor: colors.bgMuted,
    position: "relative",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  imageHidden: {
    opacity: 0,
  },
  fallback: {
    flex: 1,
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.chrome,
  },
  fallbackLogo: {
    width: 64,
    height: 64,
    opacity: 0.9,
  },
  overlay: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    gap: 2,
  },
  overlayTitle: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 13,
    textShadowColor: "rgba(0,0,0,0.35)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  overlaySub: {
    color: "rgba(255,255,255,0.88)",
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
