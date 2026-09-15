import { StyleSheet } from "react-native";

/** Consumer app — warm cream + gold shop palette. */
export const colors = {
  bg: "#FFFFFF",
  bgSoft: "#FBF8F1",
  bgMuted: "#F4F0E6",
  bgDeep: "#FFFFFF",
  bgSurface: "#FFFFFF",
  bgElevated: "#FBF8F1",
  bgInput: "#F4F0E6",

  border: "#E8E0D0",
  borderStrong: "#D4C9B4",
  borderAccent: "rgba(212, 175, 90, 0.4)",

  text: "#1A1814",
  textSoft: "#5C564C",
  muted: "#8A8376",

  primary: "#D4AF5A",
  primaryBright: "#E8C56E",
  primaryMuted: "#B8943F",
  primaryDim: "rgba(212, 175, 90, 0.14)",
  primaryDimStrong: "rgba(212, 175, 90, 0.24)",

  deal: "#EA580C",
  dealBright: "#F97316",
  dealDim: "rgba(234, 88, 12, 0.12)",
  dealBorder: "rgba(234, 88, 12, 0.28)",

  clearance: "#0D9488",
  clearanceDim: "rgba(13, 148, 136, 0.12)",
  clearanceBorder: "rgba(13, 148, 136, 0.28)",

  teal: "#0D9488",
  tealDim: "rgba(13, 148, 136, 0.12)",

  onPrimary: "#1A1814",

  /** Semantic — never use gold for success */
  success: "#15803D",
  successDim: "rgba(21, 128, 61, 0.12)",
  warning: "#B45309",
  warningDim: "rgba(180, 83, 9, 0.12)",
  error: "#DC2626",
  errorDim: "rgba(220, 38, 38, 0.1)",
  info: "#0369A1",
  infoDim: "rgba(3, 105, 161, 0.12)",

  shadow: "#1A1814",
};

export const spacing = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
};

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
};

export const shadows = {
  card: {
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  nav: {
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 8,
  },
};

export const typography = {
  display: {
    fontSize: 28,
    fontWeight: "700" as const,
    letterSpacing: -0.4,
    color: colors.text,
  },
  title: {
    fontSize: 20,
    fontWeight: "700" as const,
    color: colors.text,
  },
  section: {
    fontSize: 16,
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
    letterSpacing: 1.1,
    textTransform: "uppercase" as const,
    color: colors.primaryMuted,
  },
};

export const shared = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  scroll: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: 120,
    gap: spacing.md,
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
    gap: spacing.md,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.bg,
  },
});
