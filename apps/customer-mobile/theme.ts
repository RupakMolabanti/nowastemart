import { StyleSheet } from "react-native";

/** Consumer app — light palette with navy blue (distinct from owner dashboard dark/gold). */
export const colors = {
  bg: "#FFFFFF",
  bgSoft: "#F8FAFC",
  bgMuted: "#F1F5F9",
  bgDeep: "#FFFFFF",
  bgSurface: "#FFFFFF",
  bgElevated: "#F8FAFC",
  bgInput: "#F1F5F9",

  border: "#E2E8F0",
  borderStrong: "#CBD5E1",
  borderAccent: "rgba(30, 58, 138, 0.28)",

  text: "#0F172A",
  textSoft: "#475569",
  muted: "#64748B",

  primary: "#1E3A8A",
  primaryBright: "#3B82F6",
  primaryMuted: "#1E40AF",
  primaryDim: "rgba(30, 58, 138, 0.1)",
  primaryDimStrong: "rgba(30, 58, 138, 0.18)",

  deal: "#EA580C",
  dealBright: "#F97316",
  dealDim: "rgba(234, 88, 12, 0.12)",
  dealBorder: "rgba(234, 88, 12, 0.28)",

  teal: "#4F6B9A",
  tealDim: "rgba(79, 107, 154, 0.12)",

  onPrimary: "#FFFFFF",

  success: "#1E3A8A",
  successDim: "rgba(30, 58, 138, 0.1)",
  error: "#DC2626",
  errorDim: "rgba(220, 38, 38, 0.08)",

  shadow: "#0F172A",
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
