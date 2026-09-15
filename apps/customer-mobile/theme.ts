import { StyleSheet } from "react-native";

/** Consumer app — fresh market: mint wash + deep green + coral deals. */
export const colors = {
  bg: "#FFFFFF",
  bgSoft: "#F3FAF6",
  bgMuted: "#E8F5EE",
  bgDeep: "#FFFFFF",
  bgSurface: "#FFFFFF",
  bgElevated: "#F3FAF6",
  bgInput: "#F0F7F3",

  border: "#D7E8DE",
  borderStrong: "#B8D4C4",
  borderAccent: "rgba(21, 128, 61, 0.35)",

  text: "#14201A",
  textSoft: "#3D5248",
  muted: "#6B8176",

  primary: "#15803D",
  primaryBright: "#22C55E",
  primaryMuted: "#166534",
  primaryDim: "rgba(21, 128, 61, 0.12)",
  primaryDimStrong: "rgba(21, 128, 61, 0.22)",

  deal: "#F04336",
  dealBright: "#FB7185",
  dealDim: "rgba(240, 67, 54, 0.12)",
  dealBorder: "rgba(240, 67, 54, 0.28)",

  clearance: "#0F766E",
  clearanceDim: "rgba(15, 118, 110, 0.12)",
  clearanceBorder: "rgba(15, 118, 110, 0.28)",

  teal: "#0F766E",
  tealDim: "rgba(15, 118, 110, 0.12)",

  onPrimary: "#FFFFFF",

  success: "#15803D",
  successDim: "rgba(21, 128, 61, 0.12)",
  warning: "#B45309",
  warningDim: "rgba(180, 83, 9, 0.12)",
  error: "#DC2626",
  errorDim: "rgba(220, 38, 38, 0.1)",
  info: "#0369A1",
  infoDim: "rgba(3, 105, 161, 0.12)",

  shadow: "#14201A",
};

export const spacing = {
  xs: 6,
  sm: 10,
  md: 16,
  lg: 22,
  xl: 32,
};

export const radii = {
  sm: 10,
  md: 14,
  lg: 18,
  pill: 999,
};

export const shadows = {
  card: {
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  nav: {
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 8,
  },
};

export const typography = {
  display: {
    fontSize: 30,
    fontWeight: "700" as const,
    letterSpacing: -0.5,
    color: colors.text,
  },
  title: {
    fontSize: 22,
    fontWeight: "700" as const,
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
    lineHeight: 21,
  },
  caption: {
    fontSize: 12,
    color: colors.muted,
    lineHeight: 17,
  },
  label: {
    fontSize: 10,
    fontWeight: "700" as const,
    letterSpacing: 1.15,
    textTransform: "uppercase" as const,
    color: colors.primaryMuted,
  },
};

export const shared = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bgSoft,
  },
  scroll: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: 120,
    gap: spacing.lg,
  },
  authScroll: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xl,
    gap: spacing.md,
  },
  feedScroll: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: 120,
    gap: spacing.lg,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.bgSoft,
  },
});
