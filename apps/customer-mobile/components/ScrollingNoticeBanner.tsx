import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radii, spacing, fonts } from "../theme";

type ScrollingNoticeBannerProps = {
  text: string;
};

/** Highlighted marquee strip — continuous horizontal scroll for short notices. */
export function ScrollingNoticeBanner({ text }: ScrollingNoticeBannerProps) {
  const anim = useRef(new Animated.Value(0)).current;
  const [trackW, setTrackW] = useState(0);
  const gap = 48;
  const message = useMemo(() => text.trim(), [text]);

  useEffect(() => {
    if (trackW <= 0) return;
    anim.setValue(0);
    const duration = Math.max(14000, trackW * 28);
    const loop = Animated.loop(
      Animated.timing(anim, {
        toValue: 1,
        duration,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [anim, trackW, message]);

  const translateX = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -(trackW + gap)],
  });

  return (
    <View style={styles.wrap} accessibilityRole="text" accessibilityLabel={message}>
      <Ionicons name="information-circle" size={16} color={colors.warning} style={styles.icon} />
      <View style={styles.viewport}>
        <Animated.View style={[styles.row, { transform: [{ translateX }] }]}>
          <View
            style={styles.segment}
            onLayout={(e) => setTrackW(e.nativeEvent.layout.width)}
          >
            <Text style={styles.text} numberOfLines={1}>
              {message}
            </Text>
          </View>
          <View style={[styles.segment, { marginLeft: gap }]}>
            <Text style={styles.text} numberOfLines={1}>
              {message}
            </Text>
          </View>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.warningDim,
    borderWidth: 1,
    borderColor: "rgba(180, 83, 9, 0.28)",
    borderRadius: radii.md,
    paddingVertical: 9,
    paddingHorizontal: spacing.sm,
    overflow: "hidden",
  },
  icon: { flexShrink: 0 },
  viewport: {
    flex: 1,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
  segment: {
    flexDirection: "row",
    alignItems: "center",
  },
  text: {
    color: colors.warning,
    fontSize: 12,
    fontFamily: fonts.bold,
    letterSpacing: 0.1,
  },
});