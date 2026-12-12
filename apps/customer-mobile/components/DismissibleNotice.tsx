import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radii, spacing, fonts } from "../theme";

/** In-memory session dismissals (works on native + web without sessionStorage). */
const dismissedKeys = new Set<string>();

type DismissibleNoticeProps = {
  text: string;
  storageKey?: string;
};

/** Static one-line notice; dismiss hides for the rest of the session. */
export function DismissibleNotice({ text, storageKey = "default" }: DismissibleNoticeProps) {
  const [hidden, setHidden] = useState(() => {
    if (dismissedKeys.has(storageKey)) return true;
    try {
      return typeof sessionStorage !== "undefined" && sessionStorage.getItem(`notice:${storageKey}`) === "1";
    } catch {
      return false;
    }
  });

  if (hidden) return null;

  function dismiss() {
    dismissedKeys.add(storageKey);
    setHidden(true);
    try {
      if (typeof sessionStorage !== "undefined") sessionStorage.setItem(`notice:${storageKey}`, "1");
    } catch {
      /* private mode / native */
    }
  }

  return (
    <View style={styles.wrap} accessibilityRole="text" accessibilityLabel={text}>
      <Ionicons name="information-circle" size={18} color="#92400E" style={styles.icon} />
      <Text style={styles.text}>{text}</Text>
      <Pressable
        onPress={dismiss}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel="Dismiss notice"
        style={styles.close}
      >
        <Ionicons name="close" size={18} color={colors.textSoft} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "#FEF3C7",
    borderWidth: 1,
    borderColor: "rgba(146, 64, 14, 0.28)",
    borderRadius: radii.md,
    paddingVertical: 10,
    paddingHorizontal: spacing.sm,
  },
  icon: { marginTop: 1, flexShrink: 0 },
  text: {
    flex: 1,
    // ~7.5:1 on #FEF3C7 — WCAG AA body
    color: "#78350F",
    fontSize: 13,
    fontFamily: fonts.semibold,
    lineHeight: 18,
  },
  close: { padding: 2, flexShrink: 0 },
});