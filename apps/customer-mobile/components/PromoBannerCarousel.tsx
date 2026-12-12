import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Dimensions,
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Image } from "expo-image";
import { CUSTOMER_BRAND_LOGO } from "../lib/brand";
import { toCustomerProductName } from "../lib/displayName";
import { SkeletonBlock } from "./Skeleton";
import { colors, radii, spacing, fonts } from "../theme";

export type PromoBannerItem = {
  bannerId: string;
  storeId: string;
  storeName: string;
  imageUrl: string;
  title?: string;
  productIds: string[];
};

const GAP = 12;
/**
 * OpenAI portrait posters are 2:3 (1024×1536). Match that so we never crop the design.
 */
const POSTER_ASPECT = 2 / 3; // width / height
const MAX_POSTER_HEIGHT = 520;
/** If the CDN never fires onLoad/onError, stop showing a blank gray block. */
const IMAGE_LOAD_TIMEOUT_MS = 5000;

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
  const track = trackWidth > 0 ? trackWidth : Math.max(260, Math.min(windowWidth, 430) - spacing.md * 4);
  const visible = useMemo(
    () => banners.filter((b) => Boolean(b.imageUrl?.trim())),
    [banners]
  );
  const multi = visible.length > 1;
  // Single poster fills the row; multi peeks the next card like a promo reel.
  const cardWidth = multi
    ? Math.round(Math.min(track * 0.78, track - 24))
    : Math.round(track);
  const naturalHeight = Math.round(cardWidth / POSTER_ASPECT);
  const cardHeight = Math.min(naturalHeight, MAX_POSTER_HEIGHT);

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

  // Warm the first posters as soon as URLs arrive so login→home feels less blank.
  useEffect(() => {
    const urls = visible.map((b) => b.imageUrl).filter(Boolean).slice(0, 3);
    for (const url of urls) {
      void Image.prefetch(url, "memory-disk").catch(() => undefined);
    }
  }, [visible.map((b) => b.bannerId).join("|")]);

  // Time out stuck image loads so the hero never stays blank gray forever.
  useEffect(() => {
    if (!visible.length) return;
    const timers = visible.map((banner) =>
      setTimeout(() => {
        setLoadedIds((prev) => {
          if (prev[banner.bannerId]) return prev;
          setFailedIds((f) => (f[banner.bannerId] ? f : { ...f, [banner.bannerId]: true }));
          return prev;
        });
      }, IMAGE_LOAD_TIMEOUT_MS)
    );
    return () => timers.forEach(clearTimeout);
  }, [visible.map((b) => b.bannerId).join("|")]);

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
        contentContainerStyle={{ gap: GAP, paddingRight: Math.max(0, track - cardWidth) }}
      >
        {visible.map((banner, bannerIndex) => {
          const caption = banner.storeName?.trim() || "";
          const title = banner.title?.trim() ? toCustomerProductName(banner.title.trim()) : "";
          const failed = failedIds[banner.bannerId];
          const loaded = loadedIds[banner.bannerId];
          return (
            <Pressable
              key={banner.bannerId}
              onPress={() => onPressBanner?.(banner)}
              unstable_pressDelay={Platform.OS === "android" ? 180 : 0}
              style={[styles.card, { width: cardWidth }]}
              accessibilityRole="button"
              accessibilityLabel={banner.title || banner.storeName || "Promo banner"}
            >
              <View style={[styles.imageFrame, { height: cardHeight }]} collapsable={false}>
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
                      style={styles.image}
                      contentFit="contain"
                      cachePolicy="memory-disk"
                      // Stable by list index — do not tie to the carousel scroll position.
                      priority={bannerIndex < 2 ? "high" : "normal"}
                      transition={0}
                      onLoad={() => setLoadedIds((prev) => (prev[banner.bannerId] ? prev : { ...prev, [banner.bannerId]: true }))}
                      onError={() => setFailedIds((prev) => (prev[banner.bannerId] ? prev : { ...prev, [banner.bannerId]: true }))}
                    />
                  </>
                )}
              </View>
              {(caption || title) && !failed ? (
                <View style={styles.caption}>
                  {caption ? (
                    <Text style={styles.captionTitle} numberOfLines={1}>
                      {caption}
                    </Text>
                  ) : null}
                  {title && title !== caption ? (
                    <Text style={styles.captionSub} numberOfLines={1}>
                      {title}
                    </Text>
                  ) : null}
                </View>
              ) : null}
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
  caption: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 2,
    backgroundColor: colors.bgElevated,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  captionTitle: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: 13,
  },
  captionSub: {
    color: colors.muted,
    fontFamily: fonts.medium,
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
