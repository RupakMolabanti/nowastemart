import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import {formatAud } from "../lib/currency";
import { toCustomerProductName } from "../lib/displayName";
import { displayImageUrl } from "../lib/images";
import {
  getImageRecoveryGeneration,
  subscribeImageRecovery,
} from "../lib/imageRecovery";
import { formatDiscountPercent } from "../lib/format";
import { calculatePlatformFee } from "../lib/platformFee";
import {
  CUSTOMER_APP_NAME,
  CUSTOMER_APP_TAGLINE,
  CUSTOMER_BRAND_LOGO,
  CUSTOMER_BRAND_WORDMARK,
  LEGAL_PRIVACY_URL,
  LEGAL_TERMS_URL,
  SUPPORT_EMAIL,
} from "../lib/brand";
import { colors, radii, shadows, spacing, typography } from "../theme";
import { SkeletonBlock } from "./Skeleton";

/** Tinted page wash; auth adds soft amber orbs on top. */
export function AmbientBackground({ subtle }: { subtle?: boolean } = {}) {
  if (subtle) {
    return (
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bgSoft }]} pointerEvents="none" />
    );
  }
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bgSoft }]} pointerEvents="none">
      <View style={[styles.orb, styles.orbMint]} />
      <View style={[styles.orb, styles.orbLeaf]} />
    </View>
  );
}

export function BrandHeader({ subtitle }: { subtitle?: string }) {
  return (
    <View style={styles.hero}>
      <View style={styles.brandRow}>
        <View style={styles.brandMark}>
          <Image source={CUSTOMER_BRAND_LOGO} style={styles.brandMarkImage} contentFit="contain" />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Image
            source={CUSTOMER_BRAND_WORDMARK}
            style={styles.brandWordmark}
            contentFit="contain"
            accessibilityLabel={CUSTOMER_APP_NAME}
          />
          <Text style={styles.brandSub}>
            {subtitle ?? CUSTOMER_APP_TAGLINE}
          </Text>
        </View>
      </View>
    </View>
  );
}

export function HelpSupport() {
  return (
    <Card>
      <Text style={typography.label}>Help</Text>
      <SectionTitle>Need help?</SectionTitle>
      <Text style={typography.body}>
        Questions about deals, your account, or pickup visits? Contact our support team.
      </Text>
      <PrimaryButton label={`Email ${SUPPORT_EMAIL}`} onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16, marginTop: 12, justifyContent: "center" }}>
        <Pressable
          onPress={() => void Linking.openURL(LEGAL_PRIVACY_URL)}
          accessibilityRole="link"
          accessibilityLabel="Privacy Policy"
        >
          <Text style={{ ...typography.body, color: colors.primary, fontWeight: "600" }}>Privacy Policy</Text>
        </Pressable>
        <Pressable
          onPress={() => void Linking.openURL(LEGAL_TERMS_URL)}
          accessibilityRole="link"
          accessibilityLabel="Terms of Use"
        >
          <Text style={{ ...typography.body, color: colors.primary, fontWeight: "600" }}>Terms of Use</Text>
        </Pressable>
      </View>
    </Card>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ children }: { children: string }) {
  return <Text style={typography.section}>{children}</Text>;
}

export function PremiumInput(props: TextInputProps) {
  return (
    <TextInput
      placeholderTextColor={colors.muted}
      {...props}
      style={[styles.input, props.style]}
    />
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.btnPrimary,
        pressed && styles.btnPressed,
        disabled && styles.btnDisabled,
      ]}
    >
      <Text style={styles.btnPrimaryText}>{label}</Text>
    </Pressable>
  );
}

export function SecondaryButton({
  label,
  onPress,
  compact,
  disabled,
  active,
  fill,
}: {
  label: string;
  onPress: () => void;
  compact?: boolean;
  disabled?: boolean;
  active?: boolean;
  fill?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.btnSecondary,
        compact && styles.btnCompact,
        fill && styles.btnFill,
        active && styles.btnSecondaryActive,
        pressed && styles.btnSecondaryPressed,
        disabled && styles.btnDisabled,
      ]}
    >
      <Text style={[styles.btnSecondaryText, fill && styles.btnFillText, active && styles.btnSecondaryTextActive]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function ButtonRow({ children }: { children: React.ReactNode }) {
  return <View style={styles.buttonRow}>{children}</View>;
}

export type StatusTone = "notice" | "success" | "warning" | "error" | "info";

export function ErrorDialog({ message, onClose }: { message: string | null; onClose: () => void }) {
  return (
    <Modal visible={Boolean(message)} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.errorBackdrop} onPress={onClose}>
        <Pressable style={styles.errorCard} onPress={() => undefined}>
          <Text style={styles.errorTitle}>Please check this</Text>
          <Text style={styles.errorBody}>{message}</Text>
          <Pressable onPress={onClose} style={styles.errorOk} accessibilityRole="button">
            <Text style={styles.errorOkText}>OK</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function StatusBanner({ type, message }: { type: StatusTone; message: string }) {
  const tone = type === "notice" ? "success" : type;
  return (
    <View style={[styles.banner, styles[`banner_${tone}` as keyof typeof styles] as object]}>
      <Text style={[styles.bannerText, styles[`text_${tone}` as keyof typeof styles] as object]}>
        {message}
      </Text>
    </View>
  );
}

/**
 * Boot intro (lively): logo overshoots in, amber ring pulses, items cascade into the cart
 * with a catch-shake, then wordmark snaps up and tagline pops.
 */
export function BrandLoading({ message }: { message?: string } = {}) {
  const glowScale = useRef(new Animated.Value(0.4)).current;
  const glowOpacity = useRef(new Animated.Value(0)).current;
  const markScale = useRef(new Animated.Value(0.05)).current;
  const markOpacity = useRef(new Animated.Value(0)).current;
  const markRotate = useRef(new Animated.Value(-1)).current;
  const markY = useRef(new Animated.Value(48)).current;
  const markBounce = useRef(new Animated.Value(0)).current;
  const ring1Scale = useRef(new Animated.Value(0.4)).current;
  const ring1Opacity = useRef(new Animated.Value(0)).current;
  const ring2Scale = useRef(new Animated.Value(0.4)).current;
  const ring2Opacity = useRef(new Animated.Value(0)).current;
  const itemAnims = useRef(
    [0, 1, 2, 3, 4].map(() => ({
      x: new Animated.Value(0),
      y: new Animated.Value(0),
      opacity: new Animated.Value(0),
      scale: new Animated.Value(0.4),
      rotate: new Animated.Value(0),
    }))
  ).current;
  const sparkAnims = useRef(
    [0, 1, 2, 3, 4, 5].map(() => ({
      x: new Animated.Value(0),
      y: new Animated.Value(0),
      opacity: new Animated.Value(0),
      scale: new Animated.Value(0.2),
    }))
  ).current;
  const wordOpacity = useRef(new Animated.Value(0)).current;
  const wordY = useRef(new Animated.Value(36)).current;
  const wordScale = useRef(new Animated.Value(0.7)).current;
  const tagOpacity = useRef(new Animated.Value(0)).current;
  const tagScale = useRef(new Animated.Value(0.7)).current;
  const tagRotate = useRef(new Animated.Value(-0.4)).current;

  useEffect(() => {
    const itemPaths = [
      { fromX: -70, fromY: -110, landX: -20, landY: 10, spin: -1.2, delay: 260 },
      { fromX: 74, fromY: -120, landX: 18, landY: 8, spin: 1.4, delay: 400 },
      { fromX: -8, fromY: -140, landX: -2, landY: 14, spin: 0.6, delay: 520 },
      { fromX: -96, fromY: -40, landX: -26, landY: 18, spin: -1.8, delay: 640 },
      { fromX: 98, fromY: -28, landX: 24, landY: 16, spin: 1.6, delay: 760 },
    ];

    const flyItem = (
      anim: (typeof itemAnims)[0],
      path: (typeof itemPaths)[0],
      bounceKick: number
    ) => {
      anim.x.setValue(path.fromX);
      anim.y.setValue(path.fromY);
      anim.rotate.setValue(path.spin);
      anim.scale.setValue(0.35);
      return Animated.sequence([
        Animated.delay(path.delay),
        Animated.parallel([
          Animated.timing(anim.opacity, { toValue: 1, duration: 80, useNativeDriver: true }),
          Animated.timing(anim.x, {
            toValue: path.landX,
            duration: 420,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(anim.y, {
            toValue: path.landY,
            duration: 420,
            easing: Easing.bounce,
            useNativeDriver: true,
          }),
          Animated.timing(anim.rotate, {
            toValue: 0,
            duration: 420,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.sequence([
            Animated.timing(anim.scale, {
              toValue: 1.25,
              duration: 220,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(anim.scale, {
              toValue: 0.85,
              duration: 120,
              useNativeDriver: true,
            }),
            Animated.spring(anim.scale, {
              toValue: 1,
              friction: 4,
              tension: 160,
              useNativeDriver: true,
            }),
          ]),
        ]),
        Animated.parallel([
          Animated.timing(anim.opacity, { toValue: 0, duration: 160, useNativeDriver: true }),
          Animated.timing(anim.scale, { toValue: 0.3, duration: 160, useNativeDriver: true }),
          Animated.timing(anim.y, {
            toValue: path.landY + 10,
            duration: 160,
            useNativeDriver: true,
          }),
        ]),
        Animated.sequence([
          Animated.timing(markBounce, {
            toValue: bounceKick,
            duration: 55,
            useNativeDriver: true,
          }),
          Animated.spring(markBounce, {
            toValue: 0,
            friction: 3.2,
            tension: 180,
            useNativeDriver: true,
          }),
        ]),
      ]);
    };

    const pulseRing = (
      scale: Animated.Value,
      opacity: Animated.Value,
      delay: number,
      peak: number
    ) =>
      Animated.sequence([
        Animated.delay(delay),
        Animated.parallel([
          Animated.timing(opacity, { toValue: 0.7, duration: 120, useNativeDriver: true }),
          Animated.timing(scale, {
            toValue: peak,
            duration: 780,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
        Animated.timing(opacity, { toValue: 0, duration: 260, useNativeDriver: true }),
      ]);

    const sparkBurst = Animated.sequence([
      Animated.delay(980),
      Animated.parallel(
        sparkAnims.map((s, i) => {
          const angle = (Math.PI * 2 * i) / sparkAnims.length;
          const dist = 42 + (i % 2) * 18;
          return Animated.sequence([
            Animated.parallel([
              Animated.timing(s.opacity, { toValue: 1, duration: 60, useNativeDriver: true }),
              Animated.timing(s.scale, {
                toValue: 1.2,
                duration: 180,
                easing: Easing.out(Easing.back(2)),
                useNativeDriver: true,
              }),
              Animated.timing(s.x, {
                toValue: Math.cos(angle) * dist,
                duration: 420,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
              }),
              Animated.timing(s.y, {
                toValue: Math.sin(angle) * dist,
                duration: 420,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
              }),
            ]),
            Animated.parallel([
              Animated.timing(s.opacity, { toValue: 0, duration: 220, useNativeDriver: true }),
              Animated.timing(s.scale, { toValue: 0.2, duration: 220, useNativeDriver: true }),
            ]),
          ]);
        })
      ),
    ]);

    const markIn = Animated.parallel([
      Animated.timing(markOpacity, { toValue: 1, duration: 160, useNativeDriver: true }),
      Animated.spring(markScale, {
        toValue: 1,
        friction: 3.4,
        tension: 95,
        useNativeDriver: true,
      }),
      Animated.spring(markRotate, {
        toValue: 0,
        friction: 4,
        tension: 90,
        useNativeDriver: true,
      }),
      Animated.spring(markY, {
        toValue: 0,
        friction: 4.2,
        tension: 100,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.timing(glowOpacity, { toValue: 0.55, duration: 280, useNativeDriver: true }),
        Animated.timing(glowOpacity, { toValue: 0.28, duration: 500, useNativeDriver: true }),
      ]),
      Animated.timing(glowScale, {
        toValue: 1.15,
        duration: 700,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    const idleBob = Animated.sequence([
      Animated.delay(1500),
      Animated.loop(
        Animated.sequence([
          Animated.timing(markY, {
            toValue: -5,
            duration: 700,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(markY, {
            toValue: 0,
            duration: 700,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ])
      ),
    ]);

    const wordIn = Animated.sequence([
      Animated.delay(1100),
      Animated.parallel([
        Animated.spring(wordScale, {
          toValue: 1,
          friction: 3.8,
          tension: 120,
          useNativeDriver: true,
        }),
        Animated.timing(wordOpacity, { toValue: 1, duration: 220, useNativeDriver: true }),
        Animated.timing(wordY, {
          toValue: 0,
          duration: 380,
          easing: Easing.out(Easing.back(1.8)),
          useNativeDriver: true,
        }),
      ]),
    ]);

    const tagIn = Animated.sequence([
      Animated.delay(1320),
      Animated.parallel([
        Animated.spring(tagScale, {
          toValue: 1,
          friction: 4,
          tension: 140,
          useNativeDriver: true,
        }),
        Animated.spring(tagRotate, {
          toValue: 0,
          friction: 4,
          tension: 120,
          useNativeDriver: true,
        }),
        Animated.timing(tagOpacity, { toValue: 1, duration: 220, useNativeDriver: true }),
      ]),
    ]);

    Animated.parallel([
      markIn,
      pulseRing(ring1Scale, ring1Opacity, 60, 1.55),
      pulseRing(ring2Scale, ring2Opacity, 220, 1.85),
      flyItem(itemAnims[0], itemPaths[0], 1),
      flyItem(itemAnims[1], itemPaths[1], -1),
      flyItem(itemAnims[2], itemPaths[2], 0.8),
      flyItem(itemAnims[3], itemPaths[3], -0.7),
      flyItem(itemAnims[4], itemPaths[4], 1),
      sparkBurst,
      wordIn,
      tagIn,
      idleBob,
    ]).start();
  }, [
    glowScale,
    glowOpacity,
    markScale,
    markOpacity,
    markRotate,
    markY,
    markBounce,
    ring1Scale,
    ring1Opacity,
    ring2Scale,
    ring2Opacity,
    itemAnims,
    sparkAnims,
    wordOpacity,
    wordY,
    wordScale,
    tagOpacity,
    tagScale,
    tagRotate,
  ]);

  const markSpin = markRotate.interpolate({
    inputRange: [-1, 0],
    outputRange: ["-28deg", "0deg"],
  });
  const markNudge = markBounce.interpolate({
    inputRange: [-1, 1],
    outputRange: [-10, 10],
  });
  const tagTwist = tagRotate.interpolate({
    inputRange: [-1, 0],
    outputRange: ["-6deg", "0deg"],
  });
  const itemColors = ["#F59E0B", "#FBBF24", "#EA580C", "#34D399", "#60A5FA"] as const;
  const itemShapes = [
    styles.brandLoadingItemA,
    styles.brandLoadingItemB,
    styles.brandLoadingItemC,
    styles.brandLoadingItemD,
    styles.brandLoadingItemE,
  ] as const;
  const sparkColors = ["#F59E0B", "#FBBF24", "#FB923C", "#FDE68A", "#34D399", "#60A5FA"] as const;

  return (
    <View style={styles.brandLoading} accessibilityRole="progressbar" accessibilityLabel={message ?? "Loading"}>
      <View style={styles.brandLoadingStage}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.brandLoadingGlow,
            { opacity: glowOpacity, transform: [{ scale: glowScale }] },
          ]}
        />
        <Animated.View
          pointerEvents="none"
          style={[
            styles.brandLoadingRing,
            styles.brandLoadingRingOuter,
            { opacity: ring2Opacity, transform: [{ scale: ring2Scale }] },
          ]}
        />
        <Animated.View
          pointerEvents="none"
          style={[
            styles.brandLoadingRing,
            { opacity: ring1Opacity, transform: [{ scale: ring1Scale }] },
          ]}
        />
        <Animated.View
          style={[
            styles.brandLoadingMarkWrap,
            {
              opacity: markOpacity,
              transform: [
                { translateY: markY },
                { translateX: markNudge },
                { scale: markScale },
                { rotate: markSpin },
              ],
            },
          ]}
        >
          <Image
            source={CUSTOMER_BRAND_LOGO}
            style={styles.brandLoadingMark}
            contentFit="contain"
            accessibilityLabel={CUSTOMER_APP_NAME}
          />
        </Animated.View>
        {itemAnims.map((anim, i) => {
          const spin = anim.rotate.interpolate({
            inputRange: [-2, 2],
            outputRange: ["-360deg", "360deg"],
          });
          return (
            <Animated.View
              key={`item-${i}`}
              pointerEvents="none"
              style={[
                styles.brandLoadingItem,
                itemShapes[i],
                {
                  backgroundColor: itemColors[i],
                  opacity: anim.opacity,
                  transform: [
                    { translateX: anim.x },
                    { translateY: anim.y },
                    { scale: anim.scale },
                    { rotate: spin },
                  ],
                },
              ]}
            />
          );
        })}
        {sparkAnims.map((s, i) => (
          <Animated.View
            key={`spark-${i}`}
            pointerEvents="none"
            style={[
              styles.brandLoadingSpark,
              {
                backgroundColor: sparkColors[i],
                opacity: s.opacity,
                transform: [{ translateX: s.x }, { translateY: s.y }, { scale: s.scale }],
              },
            ]}
          />
        ))}
      </View>
      <Animated.View
        style={{
          opacity: wordOpacity,
          transform: [{ translateY: wordY }, { scale: wordScale }],
        }}
      >
        <Image
          source={CUSTOMER_BRAND_WORDMARK}
          style={styles.brandLoadingWordmark}
          contentFit="contain"
          accessibilityLabel={CUSTOMER_APP_NAME}
        />
      </Animated.View>
      <Animated.View
        style={{
          opacity: tagOpacity,
          transform: [{ scale: tagScale }, { rotate: tagTwist }],
          alignItems: "center",
          gap: 6,
        }}
      >
        <Text style={styles.brandLoadingMsg}>{CUSTOMER_APP_TAGLINE}</Text>
        {message ? <Text style={styles.brandLoadingMsg}>{message}</Text> : null}
      </Animated.View>
    </View>
  );
}

export function EmptyState({
  title,
  message,
  hint,
  actionLabel,
  onAction,
}: {
  title?: string;
  /** @deprecated Prefer `hint` — kept for call-site compatibility */
  message?: string;
  hint?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const body = hint ?? message;
  return (
    <View style={styles.emptyState}>
      {title ? <Text style={styles.emptyTitle}>{title}</Text> : null}
      {body ? <Text style={typography.body}>{body}</Text> : null}
      {actionLabel && onAction ? (
        <View style={{ marginTop: spacing.sm }}>
          <SecondaryButton label={actionLabel} onPress={onAction} />
        </View>
      ) : null}
    </View>
  );
}

export function LoadMoreButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return <SecondaryButton label={label} onPress={onPress} disabled={disabled} />;
}

export function PaginationBar({
  page,
  hasMore,
  loading,
  onPrev,
  onNext,
}: {
  page: number;
  hasMore: boolean;
  loading?: boolean;
  onPrev: () => void;
  onNext: () => void;
}) {
  return (
    <View style={styles.pager}>
      <Pressable
        onPress={onPrev}
        disabled={loading || page <= 1}
        style={({ pressed }) => [
          styles.pagerBtn,
          (loading || page <= 1) && styles.pagerBtnDisabled,
          pressed && page > 1 && !loading && { opacity: 0.85 },
        ]}
      >
        <Text style={styles.pagerBtnText}>Prev</Text>
      </Pressable>
      <Text style={styles.pagerLabel}>Page {page}</Text>
      <Pressable
        onPress={onNext}
        disabled={loading || !hasMore}
        style={({ pressed }) => [
          styles.pagerBtn,
          (loading || !hasMore) && styles.pagerBtnDisabled,
          pressed && hasMore && !loading && { opacity: 0.85 },
        ]}
      >
        <Text style={styles.pagerBtnText}>Next</Text>
      </Pressable>
    </View>
  );
}

export function ProductImage({
  uri,
  size = 72,
  fill = false,
  priority = "normal",
  category,
  label,
}: {
  uri?: string;
  size?: number;
  /** Stretch to the parent (shop cards). */
  fill?: boolean;
  priority?: "low" | "normal" | "high";
  category?: string;
  label?: string;
}) {
  const preferred = displayImageUrl(uri, size >= 180 ? "detail" : "card");
  const [src, setSrc] = useState(preferred);
  const [failed, setFailed] = useState(false);
  const [retries, setRetries] = useState(0);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    setSrc(preferred);
    setFailed(false);
    setRetries(0);
  }, [preferred]);

  // After memory pressure / returning to foreground, retry blanked images.
  useEffect(() => {
    return subscribeImageRecovery(() => {
      if (!uri) return;
      setFailed(false);
      setRetries(0);
      setSrc(preferred || uri);
      setReloadToken((n) => n + 1);
    });
  }, [uri, preferred]);

  const frame = fill
    ? { width: "100%" as const, height: "100%" as const }
    : { width: size, height: size };

  if (!uri || failed) {
    return (
      <View
        style={{
          ...frame,
          borderRadius: radii.sm,
          backgroundColor: colors.bgMuted,
          borderWidth: fill ? 0 : 1,
          borderColor: colors.border,
          alignItems: "center",
          justifyContent: "center",
          padding: 8,
          gap: 4,
        }}
        accessibilityLabel={label || category || "Product image placeholder"}
      >
        <Image
          source={CUSTOMER_BRAND_LOGO}
          style={{ width: Math.min(48, (fill ? 96 : size) * 0.45), height: Math.min(48, (fill ? 96 : size) * 0.45), opacity: 0.85 }}
          contentFit="contain"
        />
        {category ? (
          <Text
            numberOfLines={2}
            style={{
              fontSize: Math.max(10, Math.round((fill ? 96 : size) * 0.08)),
              fontWeight: "600",
              color: colors.muted,
              textAlign: "center",
            }}
          >
            {category}
          </Text>
        ) : null}
      </View>
    );
  }
  return (
    <View style={{ ...frame, borderRadius: radii.sm, overflow: "hidden", backgroundColor: colors.bgMuted }}>
      <Image
        key={`${src}-${reloadToken}-${getImageRecoveryGeneration()}`}
        source={{ uri: src }}
        style={{ width: "100%", height: "100%", borderRadius: radii.sm }}
        contentFit="cover"
        priority={priority}
        cachePolicy="memory-disk"
        recyclingKey={uri}
        transition={0}
        onError={() => {
          if (uri && src !== uri) {
            setSrc(uri);
            return;
          }
          if (retries < 2) {
            setRetries((n) => n + 1);
            setReloadToken((n) => n + 1);
            return;
          }
          setFailed(true);
        }}
      />
    </View>
  );
}

export function ProductCodeRow({ barcode: _barcode, sku: _sku }: { barcode?: string; sku?: string }) {
  // EAN / SKU are not shown in the customer app.
  return null;
}

export function CartQtyControls({
  quantity,
  maxQuantity,
  onIncrease,
  onDecrease,
  onRemove,
}: {
  quantity: number;
  maxQuantity?: number;
  onIncrease: () => void;
  onDecrease: () => void;
  onRemove: () => void;
}) {
  const atMax = maxQuantity != null && quantity >= maxQuantity;
  return (
    <ButtonRow>
      <SecondaryButton label="−" onPress={onDecrease} compact />
      <Text style={styles.qtyLabel}>{quantity}</Text>
      <SecondaryButton label="+" onPress={onIncrease} compact disabled={atMax} />
      <SecondaryButton label="Remove" onPress={onRemove} compact />
    </ButtonRow>
  );
}

/** Soften ALL-CAPS / POS abbreviations for shop cards. */
function toShopTitle(name: string) {
  return toCustomerProductName(name);
}

export function OfferCard({
  name,
  storeName,
  discountPercent,
  originalPrice,
  discountedPrice,
  quantity,
  expiryLabel,
  isDamaged,
  barcode,
  sku,
  imageUrl,
  imagePriority = "normal",
  cartQty = 0,
  watching,
  compact,
  onDetails,
  onAddCart,
  onIncrease,
  onDecrease,
  onRemove,
  onNotifyMe,
  onOpenStore,
}: {
  name: string;
  storeName: string;
  discountPercent: number;
  originalPrice: number;
  discountedPrice: number;
  quantity: number;
  expiryLabel?: string | null;
  isDamaged: boolean;
  barcode?: string;
  sku?: string;
  imageUrl?: string;
  imagePriority?: "low" | "normal" | "high";
  cartQty?: number;
  watching?: boolean;
  /** Vertical commerce card (Blinkit / Swiggy style) */
  compact?: boolean;
  onDetails: () => void;
  onAddCart: () => void;
  onIncrease?: () => void;
  onDecrease?: () => void;
  onRemove?: () => void;
  onNotifyMe?: () => void;
  onOpenStore?: () => void;
}) {
  const qty = Number(quantity);
  const outOfStock = !Number.isFinite(qty) || qty <= 0;
  const roundedOff = formatDiscountPercent(discountPercent);
  const hasDeal = roundedOff >= 1;
  const inCart = cartQty > 0;
  const price = hasDeal ? discountedPrice : originalPrice;
  const displayName = toShopTitle(name);

  if (compact) {
    return (
      <Pressable
        onPress={onDetails}
        style={({ pressed }) => [styles.shopCard, outOfStock && styles.offerCardOos, pressed && { opacity: 0.92 }]}
      >
        <View style={styles.shopImageWrap}>
          {imageUrl ? (
            <ProductImage uri={imageUrl} fill priority={imagePriority} />
          ) : (
            <View style={[styles.shopImage, styles.shopImagePlaceholder]}>
              <Image
                source={CUSTOMER_BRAND_LOGO}
                style={{ width: 40, height: 40, opacity: 0.75 }}
                contentFit="contain"
              />
            </View>
          )}
          {hasDeal && !outOfStock ? (
            <View style={styles.shopBadge}>
              <Text style={styles.shopBadgeText}>{roundedOff}% OFF</Text>
            </View>
          ) : null}
          {isDamaged ? (
            <View style={[styles.shopBadge, styles.shopBadgeClearance]}>
              <Text style={styles.shopBadgeClearanceText}>Imperfect</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.shopBody}>
          <Text style={styles.shopName} numberOfLines={2}>
            {displayName}
          </Text>
          <Text style={styles.shopMeta} numberOfLines={1}>
            {toShopTitle(storeName)}
            {outOfStock ? " · Out of stock" : ""}
          </Text>
          <View style={styles.shopPriceRow}>
            <Text style={styles.shopPrice}>{formatAud(price)}</Text>
            {hasDeal && !outOfStock ? <Text style={styles.shopWas}>{formatAud(originalPrice)}</Text> : null}
          </View>
          {!outOfStock ? (
            inCart && onIncrease && onDecrease ? (
              <View style={styles.shopQtyRow}>
                <Pressable
                  onPress={(e) => {
                    e?.stopPropagation?.();
                    onDecrease();
                  }}
                  hitSlop={8}
                  style={styles.shopQtyBtnLarge}
                >
                  <Text style={styles.shopQtyBtnText}>−</Text>
                </Pressable>
                <Text style={styles.shopQtyValLarge}>{cartQty}</Text>
                <Pressable
                  onPress={(e) => {
                    e?.stopPropagation?.();
                    onIncrease();
                  }}
                  hitSlop={8}
                  style={styles.shopQtyBtnLarge}
                >
                  <Text style={styles.shopQtyBtnText}>+</Text>
                </Pressable>
              </View>
            ) : (
              <Pressable
                onPress={(e) => {
                  e?.stopPropagation?.();
                  onAddCart();
                }}
                style={styles.shopAddBtnFull}
                accessibilityRole="button"
                accessibilityLabel={`Add ${displayName} to cart`}
              >
                <Text style={styles.shopAddBtnText}>Add to cart</Text>
              </Pressable>
            )
          ) : onNotifyMe ? (
            <Pressable
              onPress={(e) => {
                e?.stopPropagation?.();
                onNotifyMe();
              }}
              style={[
                styles.shopAddBtnFull,
                styles.shopNotifyBtnFull,
                watching && styles.shopNotifyBtnWatching,
              ]}
            >
              <Text style={[styles.shopNotifyText, watching && styles.shopNotifyTextWatching]}>
                {watching ? "Watching" : "Notify me"}
              </Text>
            </Pressable>
          ) : null}
          {onOpenStore ? (
            <Pressable
              onPress={(e) => {
                e?.stopPropagation?.();
                onOpenStore();
              }}
              style={styles.shopStoreBtn}
              accessibilityRole="button"
              accessibilityLabel={`Browse more products from ${storeName}`}
            >
              <Text style={styles.shopStoreBtnText} numberOfLines={1}>
                More from this store
              </Text>
            </Pressable>
          ) : null}
        </View>
      </Pressable>
    );
  }

  return (
    <View style={[styles.offerCard, outOfStock && styles.offerCardOos]}>
      <View style={styles.offerHeaderRow}>
        <ProductImage uri={imageUrl} size={96} priority={imagePriority} />
        <View style={{ flex: 1, gap: 6 }}>
          <View style={styles.offerTop}>
            {outOfStock ? (
              <View style={styles.oosPill}>
                <Text style={styles.oosPillText}>Out of stock</Text>
              </View>
            ) : hasDeal ? (
              <View style={styles.discountPill}>
                <Text style={styles.discountPillText}>{roundedOff}% OFF</Text>
              </View>
            ) : null}
            {isDamaged ? (
              <View style={styles.damagedPill}>
                <Text style={styles.damagedPillText}>Imperfect Sale</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.offerName} numberOfLines={2}>
            {displayName}
          </Text>
          <Text style={styles.offerStore}>{toShopTitle(storeName)}</Text>
        </View>
      </View>
      <Text style={styles.offerUnified}>
        <Text style={styles.offerUnifiedPrice}>{formatAud(price)}</Text>
        {hasDeal && !outOfStock ? <Text style={styles.priceWas}> {formatAud(originalPrice)}</Text> : null}
        {outOfStock ? " · currently unavailable" : ` · ${quantity} left`}
      </Text>
      <ButtonRow>
        <PrimaryButton label="View" onPress={onDetails} />
        {outOfStock ? (
          watching ? (
            <SecondaryButton label="Watching" onPress={() => onNotifyMe?.()} compact active />
          ) : (
            <PrimaryButton label="Notify me" onPress={() => onNotifyMe?.()} />
          )
        ) : inCart ? null : (
          <PrimaryButton label="Add to cart" onPress={onAddCart} />
        )}
      </ButtonRow>
      {onOpenStore ? (
        <SecondaryButton label="More from this store" onPress={onOpenStore} />
      ) : null}
      {!outOfStock && inCart && onIncrease && onDecrease && onRemove ? (
        <CartQtyControls
          quantity={cartQty}
          maxQuantity={quantity}
          onIncrease={onIncrease}
          onDecrease={onDecrease}
          onRemove={onRemove}
        />
      ) : null}
    </View>
  );
}

export function CategoryChip({
  label,
  count,
  active,
  onPress,
}: {
  label: string;
  count?: number;
  active?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.categoryChip, active && styles.categoryChipActive]}>
      <Text style={[styles.categoryChipText, active && styles.categoryChipTextActive]} numberOfLines={1}>
        {label}
        {count != null ? ` (${count})` : ""}
      </Text>
    </Pressable>
  );
}

export function BottomNav({
  active,
  cartCount = 0,
  onHome,
  onDeals,
  onList,
  onOrders,
  onAccount,
}: {
  active: "home" | "deals" | "list" | "orders" | "account";
  cartCount?: number;
  onHome: () => void;
  onDeals: () => void;
  onList: () => void;
  onOrders: () => void;
  onAccount: () => void;
}) {
  const insets = useSafeAreaInsets();
  const items = [
    { key: "home" as const, label: "Home", icon: "home-outline" as const, iconActive: "home" as const, onPress: onHome },
    { key: "deals" as const, label: "Deals", icon: "pricetag-outline" as const, iconActive: "pricetag" as const, onPress: onDeals },
    { key: "list" as const, label: "Cart", icon: "cart-outline" as const, iconActive: "cart" as const, onPress: onList },
    { key: "orders" as const, label: "Orders", icon: "receipt-outline" as const, iconActive: "receipt" as const, onPress: onOrders },
    { key: "account" as const, label: "Account", icon: "person-outline" as const, iconActive: "person" as const, onPress: onAccount },
  ];

  return (
    <View style={[styles.bottomNav, { paddingBottom: Math.max(10, insets.bottom) }]}>
      {items.map((item) => {
        const isActive = active === item.key;
        const showBadge = item.key === "list" && cartCount > 0;
        return (
          <Pressable
            key={item.key}
            onPress={item.onPress}
            style={styles.navItem}
            accessibilityRole="button"
            accessibilityLabel={showBadge ? `${item.label}, ${cartCount} items` : item.label}
          >
            <View style={[styles.navPill, isActive && styles.navPillActive]}>
              <View>
                <Ionicons
                  name={isActive ? item.iconActive : item.icon}
                  size={20}
                  color={isActive ? colors.primary : colors.muted}
                />
                {showBadge ? (
                  <View style={styles.navBadge}>
                    <Text style={styles.navBadgeText}>{cartCount > 99 ? "99+" : String(cartCount)}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.navLabel, isActive && styles.navLabelActive]}>{item.label}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function JsonPanel({ data }: { data: unknown }) {
  return (
    <View style={styles.jsonPanel}>
      <Text style={styles.jsonText}>{data ? JSON.stringify(data, null, 2) : "Nothing loaded yet."}</Text>
    </View>
  );
}

export function CartSummary({
  subtotal,
  deliveryFee,
  platformFee,
  fulfillmentLabel,
  itemCount,
  paymentLabel,
  addressSummary,
  walletBalance = 0,
  useWalletCredit = false,
  walletAmountApplied,
}: {
  subtotal: number;
  deliveryFee: number;
  /** When omitted, fee is estimated from tiered service fee (same as server). */
  platformFee?: number;
  fulfillmentLabel?: string;
  itemCount: number;
  paymentLabel?: string;
  addressSummary?: string;
  walletBalance?: number;
  useWalletCredit?: boolean;
  /** Exact wallet amount already applied on a placed order (preferred over preview math). */
  walletAmountApplied?: number;
}) {
  const fee =
    platformFee != null && platformFee >= 0
      ? platformFee
      : calculatePlatformFee(Math.max(0, subtotal) + Math.max(0, deliveryFee));
  const total = Math.max(0, subtotal) + Math.max(0, deliveryFee) + Math.max(0, fee);
  const walletApplied =
    walletAmountApplied != null && walletAmountApplied > 0
      ? Math.min(walletAmountApplied, total)
      : useWalletCredit && walletBalance > 0
        ? Math.min(walletBalance, total)
        : 0;
  const amountDue = Math.max(0, Math.round((total - walletApplied) * 100) / 100);
  return (
    <View style={styles.cartSummary}>
      <Text style={styles.cartSummaryTitle}>Order summary</Text>
      {fulfillmentLabel ? (
        <View style={styles.cartSummaryRow}>
          <Text style={typography.body}>Fulfillment</Text>
          <Text style={typography.body}>{fulfillmentLabel}</Text>
        </View>
      ) : null}
      {paymentLabel ? (
        <View style={styles.cartSummaryRow}>
          <Text style={typography.body}>Payment</Text>
          <Text style={typography.body}>{paymentLabel}</Text>
        </View>
      ) : null}
      {addressSummary ? (
        <View style={{ marginBottom: 8 }}>
          <Text style={typography.body}>Deliver to</Text>
          <Text style={{ ...typography.body, color: colors.muted, marginTop: 2 }}>{addressSummary}</Text>
        </View>
      ) : null}
      <View style={styles.cartSummaryRow}>
        <Text style={typography.body}>
          Subtotal ({itemCount} item{itemCount === 1 ? "" : "s"})
        </Text>
        <Text style={typography.body}>{formatAud(subtotal)}</Text>
      </View>
      <View style={styles.cartSummaryRow}>
        <Text style={typography.body}>
          {fulfillmentLabel && fulfillmentLabel !== "Collect in store" ? "Delivery fee" : "Delivery"}
        </Text>
        <Text style={typography.body}>{deliveryFee > 0 ? formatAud(deliveryFee) : "Free"}</Text>
      </View>
      <View style={styles.cartSummaryRow}>
        <Text style={typography.body}>Service fee</Text>
        <Text style={typography.body}>{formatAud(fee)}</Text>
      </View>
      {walletApplied > 0 ? (
        <>
          <View style={styles.cartSummaryRow}>
            <Text style={typography.body}>Order total</Text>
            <Text style={typography.body}>{formatAud(total)}</Text>
          </View>
          <View style={styles.cartSummaryRow}>
            <Text style={typography.body}>Wallet substituted</Text>
            <Text style={{ ...typography.body, color: colors.success }}>-{formatAud(walletApplied)}</Text>
          </View>
        </>
      ) : null}
      <View style={[styles.cartSummaryRow, styles.cartSummaryTotalRow]}>
        <Text style={styles.cartSummaryTotalLabel}>{walletApplied > 0 ? "Amount due" : "Total"}</Text>
        <Text style={styles.cartSummaryTotalValue}>{formatAud(amountDue)}</Text>
      </View>
    </View>
  );
}

export function CartItemRow({
  name,
  barcode: _barcode,
  sku: _sku,
  unitPrice,
  discountedUnitPrice,
  quantity,
  imageUrl,
  onIncrease,
  onDecrease,
  onRemove,
}: {
  name: string;
  barcode?: string;
  sku?: string;
  unitPrice: number;
  discountedUnitPrice?: number;
  quantity: number;
  imageUrl?: string;
  onIncrease: () => void;
  onDecrease: () => void;
  onRemove: () => void;
}) {
  const price = discountedUnitPrice && discountedUnitPrice > 0 ? discountedUnitPrice : unitPrice;
  return (
    <View style={styles.lineItem}>
      <View style={styles.lineItemTop}>
        <ProductImage uri={imageUrl} size={56} />
        <View style={{ flex: 1 }}>
          <Text style={styles.lineItemName}>{toCustomerProductName(name)}</Text>
          <Text style={styles.lineItemPrice}>
            {formatAud(price)} × {quantity} = {formatAud(price * quantity)}
          </Text>
        </View>
      </View>
      <ButtonRow>
        <SecondaryButton label="−" onPress={onDecrease} compact />
        <Text style={styles.qtyLabel}>{quantity}</Text>
        <SecondaryButton label="+" onPress={onIncrease} compact />
        <SecondaryButton label="Remove" onPress={onRemove} compact />
      </ButtonRow>
    </View>
  );
}

export function VisitCard({
  storeName,
  when,
  status,
  items,
  onPress,
}: {
  storeName: string;
  when: string;
  status: string;
  items: { productName: string; quantity: number }[];
  onPress?: () => void;
}) {
  const body = (
    <>
      <Text style={styles.lineItemName}>{storeName}</Text>
      <Text style={typography.caption}>{when}</Text>
      <Text style={styles.statusPill}>{status}</Text>
      {items.map((item, i) => (
        <Text key={`${item.productName}-${i}`} style={typography.body}>
          • {toCustomerProductName(item.productName)} × {item.quantity}
        </Text>
      ))}
    </>
  );
  if (!onPress) return <View style={styles.lineItem}>{body}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.lineItem, pressed && { opacity: 0.85 }]}>
      {body}
    </Pressable>
  );
}

export function StoreCard({
  name,
  city,
  address,
  distanceKm,
  openStatus,
  todayHours,
  onPress,
  onBrowse,
}: {
  name: string;
  city?: string;
  address?: string;
  distanceKm?: number;
  openStatus?: string;
  todayHours?: string;
  onPress?: () => void;
  onBrowse?: () => void;
}) {
  const open = openStatus === "Open";
  const closed = openStatus === "Closed";
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={styles.lineItem}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8, alignItems: "flex-start" }}>
        <Text style={[styles.lineItemName, { flex: 1 }]}>{name}</Text>
        {openStatus ? (
          <Text style={[typography.caption, { color: open ? "#15803D" : closed ? colors.error : colors.muted, fontWeight: "700" }]}>
            {openStatus}
          </Text>
        ) : null}
      </View>
      <Text style={typography.caption}>
        {[address, city].filter(Boolean).join(", ") || "Address not listed"}
      </Text>
      {todayHours ? <Text style={typography.caption}>Today: {todayHours}</Text> : null}
      {distanceKm != null ? (
        <Text style={typography.caption}>{distanceKm.toFixed(1)} km away</Text>
      ) : null}
      {onBrowse ? <SecondaryButton label="Search this area" onPress={onBrowse} compact /> : null}
      {onPress ? <Text style={[typography.caption, { marginTop: 4 }]}>View details →</Text> : null}
    </Pressable>
  );
}

export function AiResponseCard({
  reply,
  nutritionNote,
  offers,
  onOpenProduct,
}: {
  reply: string;
  nutritionNote?: string;
  offers: {
    productId: string;
    storeId?: string;
    productName: string;
    storeName: string;
    discountedPrice: number;
    discountPercent: number;
  }[];
  onOpenProduct: (productId: string, storeId?: string) => void;
}) {
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={typography.body}>{reply}</Text>
      {nutritionNote ? (
        <View style={styles.nutritionBox}>
          <Text style={typography.label}>Nutrition</Text>
          <Text style={typography.body}>{nutritionNote}</Text>
        </View>
      ) : null}
      {offers.length > 0 ? (
        <>
          <Text style={typography.label}>Suggested products</Text>
          {offers.map((offer) => (
            <Pressable
              key={`${offer.productId}-${offer.storeId ?? ""}`}
              onPress={() => onOpenProduct(offer.productId, offer.storeId)}
              style={styles.aiOffer}
            >
              <Text style={styles.lineItemName}>{offer.productName}</Text>
              <Text style={typography.caption}>
                {offer.storeName}
                {offer.discountPercent > 0 ? ` · ${formatDiscountPercent(offer.discountPercent)}% off` : ""} · {formatAud(offer.discountedPrice)}
              </Text>
            </Pressable>
          ))}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  orb: {
    position: "absolute",
    borderRadius: 999,
    opacity: 0.2,
  },
  orbMint: {
    width: 280,
    height: 280,
    top: -100,
    right: -80,
    backgroundColor: colors.primaryBright,
    opacity: 0.28,
  },
  orbLeaf: {
    width: 200,
    height: 200,
    bottom: 60,
    left: -60,
    backgroundColor: colors.chrome,
    opacity: 0.12,
  },
  hero: {
    backgroundColor: colors.bgElevated,
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  brandMark: {
    width: 48,
    height: 48,
    borderRadius: radii.md,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  brandMarkImage: {
    width: 44,
    height: 44,
  },
  brandWordmark: {
    width: 150,
    height: 54,
  },
  brandLoading: {
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  brandLoadingStage: {
    width: 180,
    height: 180,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
    overflow: "visible",
  },
  brandLoadingGlow: {
    position: "absolute",
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: "rgba(245,158,11,0.28)",
  },
  brandLoadingRing: {
    position: "absolute",
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 3,
    borderColor: colors.primary,
  },
  brandLoadingRingOuter: {
    borderColor: "#FB923C",
    borderWidth: 2,
  },
  brandLoadingMarkWrap: {
    width: 104,
    height: 104,
    borderRadius: 26,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    ...shadows.card,
  },
  brandLoadingMark: {
    width: 84,
    height: 84,
  },
  brandLoadingItem: {
    position: "absolute",
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  brandLoadingItemA: {
    width: 18,
    height: 18,
    borderRadius: 6,
  },
  brandLoadingItemB: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  brandLoadingItemC: {
    width: 14,
    height: 20,
    borderRadius: 5,
  },
  brandLoadingItemD: {
    width: 20,
    height: 12,
    borderRadius: 6,
  },
  brandLoadingItemE: {
    width: 14,
    height: 14,
    borderRadius: 4,
  },
  brandLoadingSpark: {
    position: "absolute",
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  brandLoadingWordmark: {
    width: 196,
    height: 70,
  },
  brandLoadingMsg: {
    ...typography.caption,
    marginTop: spacing.xs,
    color: colors.muted,
    textAlign: "center",
  },
  brandSub: {
    marginTop: 4,
    fontSize: 13,
    color: colors.muted,
    lineHeight: 18,
  },
  card: {
    backgroundColor: colors.bgElevated,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.card,
  },
  input: {
    backgroundColor: colors.bgInput,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
  },
  btnPrimary: {
    backgroundColor: colors.primary,
    borderRadius: radii.sm,
    paddingVertical: 12,
    paddingHorizontal: 16,
    minWidth: 88,
    flexGrow: 1,
    alignItems: "center",
    alignSelf: "stretch",
  },
  btnPrimaryText: {
    color: colors.onPrimary,
    fontWeight: "700",
    fontSize: 14,
  },
  btnSecondary: {
    backgroundColor: colors.bgMuted,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 11,
    paddingHorizontal: 14,
    minWidth: 72,
    alignItems: "center",
  },
  btnSecondaryText: {
    color: colors.textSoft,
    fontWeight: "600",
    fontSize: 14,
  },
  btnCompact: {
    minWidth: 48,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  btnFill: {
    flexGrow: 1,
    flexBasis: 140,
  },
  btnFillText: {
    textAlign: "center",
  },
  btnPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }],
  },
  btnSecondaryPressed: {
    backgroundColor: colors.primaryDim,
    borderColor: colors.borderAccent,
  },
  btnSecondaryActive: {
    backgroundColor: colors.primaryDimStrong,
    borderColor: colors.borderAccent,
  },
  btnSecondaryTextActive: {
    color: colors.primaryMuted,
  },
  btnDisabled: {
    opacity: 0.5,
  },
  buttonRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  pager: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    marginTop: spacing.md,
    paddingVertical: spacing.sm,
  },
  pagerBtn: {
    backgroundColor: colors.bgMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minWidth: 72,
    alignItems: "center",
  },
  pagerBtnDisabled: {
    opacity: 0.4,
  },
  pagerBtnText: {
    color: colors.text,
    fontWeight: "700",
    fontSize: 13,
  },
  pagerLabel: {
    color: colors.textSoft,
    fontWeight: "700",
    fontSize: 14,
    minWidth: 72,
    textAlign: "center",
  },
  errorBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  errorCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 20,
    gap: 12,
  },
  errorTitle: {
    ...typography.section,
    color: colors.text,
  },
  errorBody: {
    ...typography.body,
    color: colors.text,
  },
  errorOk: {
    alignSelf: "flex-end",
    backgroundColor: colors.primary,
    borderRadius: radii.pill,
    paddingVertical: 10,
    paddingHorizontal: 22,
  },
  errorOkText: {
    color: colors.onPrimary,
    fontWeight: "700",
    fontSize: 15,
  },
  banner: {
    borderRadius: radii.sm,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
  },
  banner_success: {
    backgroundColor: colors.successDim,
    borderColor: "rgba(21, 128, 61, 0.28)",
  },
  banner_warning: {
    backgroundColor: colors.warningDim,
    borderColor: "rgba(180, 83, 9, 0.28)",
  },
  banner_error: {
    backgroundColor: colors.errorDim,
    borderColor: "rgba(220, 38, 38, 0.28)",
  },
  banner_info: {
    backgroundColor: colors.infoDim,
    borderColor: "rgba(3, 105, 161, 0.28)",
  },
  bannerText: { fontSize: 13, lineHeight: 18 },
  text_success: { color: colors.success },
  text_warning: { color: colors.warning },
  text_error: { color: colors.error },
  text_info: { color: colors.info },
  offerCard: {
    backgroundColor: colors.bgElevated,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
    marginTop: spacing.sm,
    ...shadows.card,
  },
  offerCardOos: {
    opacity: 0.78,
    borderColor: "rgba(220, 38, 38, 0.25)",
  },
  offerHeaderRow: {
    flexDirection: "row",
    gap: spacing.md,
    alignItems: "flex-start",
  },
  offerStore: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: "500",
  },
  codeRow: {
    color: colors.muted,
    fontSize: 11,
    fontFamily: "monospace",
  },
  emptyState: {
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.sm,
    alignItems: "flex-start",
    gap: spacing.xs,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.text,
  },
  lineItem: {
    backgroundColor: colors.bgElevated,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
    marginTop: spacing.sm,
    ...shadows.card,
  },
  lineItemTop: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  lineItemName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "600",
  },
  lineItemPrice: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: "600",
    marginTop: 4,
  },
  qtyLabel: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
    alignSelf: "center",
    minWidth: 28,
    textAlign: "center",
  },
  statusPill: {
    alignSelf: "flex-start",
    color: colors.primaryMuted,
    fontSize: 12,
    fontWeight: "700",
    backgroundColor: colors.primaryDim,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    overflow: "hidden",
  },
  nutritionBox: {
    backgroundColor: colors.tealDim,
    borderRadius: radii.sm,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderAccent,
    gap: 4,
  },
  aiOffer: {
    backgroundColor: colors.bgSoft,
    borderRadius: radii.sm,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  offerTop: {
    flexDirection: "row",
    gap: spacing.sm,
    flexWrap: "wrap",
  },
  discountPill: {
    backgroundColor: colors.dealDim,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: colors.dealBorder,
  },
  discountPillText: {
    color: colors.deal,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  damagedPill: {
    backgroundColor: colors.clearanceDim,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: colors.clearanceBorder,
  },
  damagedPillText: {
    color: colors.clearance,
    fontSize: 11,
    fontWeight: "700",
  },
  oosPill: {
    backgroundColor: colors.errorDim,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: "rgba(220, 38, 38, 0.3)",
  },
  oosPillText: {
    color: colors.error,
    fontSize: 11,
    fontWeight: "700",
  },
  categoryChip: {
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSurface,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
    marginBottom: 8,
  },
  categoryChipActive: {
    borderColor: colors.borderAccent,
    backgroundColor: colors.primaryDim,
  },
  categoryChipText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  categoryChipTextActive: {
    color: colors.primaryMuted,
  },
  offerName: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "700",
    lineHeight: 22,
  },
  offerUnified: {
    color: colors.textSoft,
    fontSize: 14,
    lineHeight: 20,
  },
  offerUnifiedPrice: {
    color: colors.deal,
    fontSize: 18,
    fontWeight: "700",
  },
  priceWas: {
    color: colors.muted,
    fontSize: 13,
    textDecorationLine: "line-through",
  },
  shopCard: {
    backgroundColor: colors.bgElevated,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    padding: 0,
    ...shadows.card,
  },
  shopImageWrap: {
    width: "100%",
    aspectRatio: 1,
    overflow: "hidden",
    backgroundColor: colors.bgSoft,
    position: "relative",
  },
  shopImage: {
    width: "100%",
    height: "100%",
  },
  shopImagePlaceholder: {
    backgroundColor: colors.bgMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  shopBody: {
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 3,
  },
  shopBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    backgroundColor: colors.deal,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  shopBadgeText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "800",
  },
  shopBadgeClearance: {
    left: undefined,
    right: 8,
    backgroundColor: colors.clearance,
  },
  shopBadgeClearanceText: {
    color: "#fff",
    fontSize: 9,
    fontWeight: "700",
  },
  shopAddBtnFull: {
    marginTop: 8,
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.card,
  },
  shopAddBtnText: {
    color: colors.onPrimary,
    fontWeight: "800",
    fontSize: 13,
    letterSpacing: 0.2,
  },
  shopNotifyBtnFull: {
    backgroundColor: colors.primary,
    borderWidth: 0,
  },
  shopNotifyBtnWatching: {
    backgroundColor: colors.primaryDimStrong,
    borderWidth: 1,
    borderColor: colors.borderAccent,
  },
  shopNotifyText: {
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.2,
    color: colors.onPrimary,
  },
  shopNotifyTextWatching: {
    color: colors.primaryMuted,
  },
  shopQtyRow: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.primary,
    borderRadius: 10,
    overflow: "hidden",
    minHeight: 40,
  },
  shopQtyBtnLarge: {
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  shopQtyBtnText: {
    color: colors.onPrimary,
    fontWeight: "800",
    fontSize: 16,
  },
  shopQtyValLarge: {
    color: colors.onPrimary,
    fontWeight: "800",
    fontSize: 14,
    minWidth: 24,
    textAlign: "center",
  },
  shopName: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 17,
    minHeight: 34,
  },
  shopMeta: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 14,
  },
  shopPriceRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
    marginTop: 2,
  },
  shopStoreBtn: {
    marginTop: 6,
    backgroundColor: colors.bgMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 8,
    alignItems: "center",
  },
  shopStoreBtnText: {
    color: colors.textSoft,
    fontSize: 11,
    fontWeight: "600",
    textAlign: "center",
  },
  shopPrice: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "800",
  },
  shopWas: {
    color: colors.muted,
    fontSize: 11,
    textDecorationLine: "line-through",
  },
  bottomNav: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 50,
    elevation: 50,
    flexDirection: "row",
    backgroundColor: colors.bgElevated,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 6,
    paddingBottom: 10,
    paddingHorizontal: 4,
    justifyContent: "space-between",
    ...shadows.nav,
  },
  navItem: {
    flex: 1,
    alignItems: "center",
  },
  navPill: {
    width: "100%",
    alignItems: "center",
    paddingVertical: 6,
    gap: 2,
    borderRadius: radii.sm,
  },
  navPillActive: {
    backgroundColor: "transparent",
  },
  navBadge: {
    position: "absolute",
    top: -4,
    right: -10,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    backgroundColor: colors.deal,
    alignItems: "center",
    justifyContent: "center",
  },
  navBadgeText: {
    color: "#fff",
    fontSize: 9,
    fontWeight: "800",
  },
  navLabel: {
    fontSize: 9,
    color: colors.muted,
    fontWeight: "600",
  },
  navLabelActive: {
    color: colors.primary,
    fontWeight: "700",
  },
  cartSummary: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 8,
  },
  cartSummaryTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 4,
  },
  cartSummaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  cartSummaryTotalRow: {
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  cartSummaryTotalLabel: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "700",
  },
  cartSummaryTotalValue: {
    color: colors.deal,
    fontSize: 20,
    fontWeight: "700",
  },
  jsonPanel: {
    backgroundColor: colors.bgInput,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    marginTop: 4,
  },
  jsonText: {
    color: colors.textSoft,
    fontSize: 12,
    lineHeight: 18,
    fontFamily: "monospace",
  },
});
