import { StyleSheet } from "react-native";

/** Consumer app — light palette with brand gold. */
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
  borderAccent: "rgba(212, 175, 90, 0.45)",

  text: "#1A1814",
  textSoft: "#5C564C",
  muted: "#8A8376",

  primary: "#D4AF5A",
  primaryBright: "#F0D78C",
  primaryMuted: "#B8943F",
  primaryDim: "rgba(212, 175, 90, 0.16)",
  primaryDimStrong: "rgba(212, 175, 90, 0.28)",

  deal: "#EA580C",
  dealBright: "#F97316",
  dealDim: "rgba(234, 88, 12, 0.12)",
  dealBorder: "rgba(234, 88, 12, 0.28)",

  teal: "#B8943F",
  tealDim: "rgba(184, 148, 63, 0.14)",

  onPrimary: "#1A1814",

  success: "#B8943F",
  successDim: "rgba(184, 148, 63, 0.14)",
  error: "#DC2626",
  errorDim: "rgba(220, 38, 38, 0.08)",

  shadow: "#1A1814",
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
    fontSize: 32,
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
    color: colors.primary,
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
