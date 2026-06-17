import { StyleSheet } from "react-native";

export const colors = {
  bgDeep: "#060608",
  bgSurface: "#121114",
  bgElevated: "#1c1a1f",
  bgInput: "#0a0a0c",

  border: "rgba(255,255,255,0.08)",
  borderStrong: "rgba(255,255,255,0.14)",
  borderGold: "rgba(212,175,90,0.35)",

  text: "#f4f1ea",
  textSoft: "#c8c2b6",
  muted: "#8a8378",

  gold: "#d4af5a",
  goldBright: "#f0d78c",
  goldMuted: "#b8943f",
  goldSoft: "#c9a84a",
  goldDim: "rgba(212,175,90,0.14)",
  goldDimStrong: "rgba(212,175,90,0.22)",

  success: "#f0d78c",
  successDim: "rgba(212,175,90,0.14)",
  error: "#e8c97a",
  errorDim: "rgba(212,175,90,0.1)",
};

export const spacing = {
  xs: 6,
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
};

export const radii = {
  sm: 10,
  md: 14,
  lg: 20,
  pill: 999,
};

export const typography = {
  display: {
    fontSize: 32,
    fontWeight: "600" as const,
    letterSpacing: -0.5,
    color: colors.text,
  },
  title: {
    fontSize: 22,
    fontWeight: "600" as const,
    color: colors.text,
  },
  section: {
    fontSize: 17,
    fontWeight: "600" as const,
    color: colors.text,
  },
  body: {
    fontSize: 14,
    color: colors.textSoft,
    lineHeight: 20,
  },
  caption: {
    fontSize: 12,
    color: colors.muted,
    lineHeight: 17,
  },
  label: {
    fontSize: 10,
    fontWeight: "700" as const,
    letterSpacing: 1.2,
    textTransform: "uppercase" as const,
    color: colors.goldBright,
  },
};

export const shared = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bgDeep,
  },
  scroll: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: 120,
    gap: spacing.md,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.bgDeep,
  },
});
