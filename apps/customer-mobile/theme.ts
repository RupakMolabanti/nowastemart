import { StyleSheet, Platform, type TextStyle } from "react-native";

/** Consumer app — B: slate + amber on white canvas. */
export const colors = {
  /** Clean white page */
  bg: "#FFFFFF",
  bgSoft: "#FFFFFF",
  bgMuted: "#F1F5F9",
  bgDeep: "#FFFFFF",
  /** Cards on white */
  bgSurface: "#FFFFFF",
  bgElevated: "#FFFFFF",
  bgInput: "#F8FAFC",

  border: "#E2E8F0",
  borderStrong: "#CBD5E1",
  borderAccent: "rgba(245, 158, 11, 0.45)",

  text: "#0F172A",
  textSoft: "#334155",
  muted: "#64748B",

  /** Slate chrome */
  chrome: "#1E293B",
  onChrome: "#FFFFFF",

  /** Amber CTAs */
  primary: "#F59E0B",
  primaryBright: "#FBBF24",
  primaryMuted: "#D97706",
  primaryDim: "rgba(245, 158, 11, 0.16)",
  primaryDimStrong: "rgba(245, 158, 11, 0.3)",

  deal: "#DC2626",
  dealBright: "#F87171",
  dealDim: "rgba(220, 38, 38, 0.12)",
  dealBorder: "rgba(220, 38, 38, 0.28)",

  clearance: "#0F766E",
  clearanceDim: "rgba(15, 118, 110, 0.12)",
  clearanceBorder: "rgba(15, 118, 110, 0.28)",

  teal: "#0F766E",
  tealDim: "rgba(15, 118, 110, 0.12)",

  onPrimary: "#0F172A",

  success: "#15803D",
  successDim: "rgba(21, 128, 61, 0.12)",
  warning: "#B45309",
  warningDim: "rgba(180, 83, 9, 0.12)",
  error: "#DC2626",
  errorDim: "rgba(220, 38, 38, 0.1)",
  info: "#0369A1",
  infoDim: "rgba(3, 105, 161, 0.12)",

  shadow: "#0F172A",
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
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  nav: {
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 10,
  },
};

/**
 * Shared brand typeface (same on iOS + Android + web).
 * Use the weight-specific family names — Android ignores fontWeight on custom fonts.
 */
export const fonts = {
  regular: "DMSans_400Regular",
  medium: "DMSans_500Medium",
  semibold: "DMSans_600SemiBold",
  bold: "DMSans_700Bold",
} as const;

export type AppFontWeight = keyof typeof fonts;

/** Map numeric/CSS weights onto the loaded DM Sans faces. */
export function fontForWeight(weight?: TextStyle["fontWeight"] | string | number): string {
  const w = String(weight ?? "400");
  if (w === "700" || w === "800" || w === "900" || w === "bold") return fonts.bold;
  if (w === "600" || w === "semibold") return fonts.semibold;
  if (w === "500" || w === "medium") return fonts.medium;
  return fonts.regular;
}

export const typography = {
  display: {
    fontFamily: fonts.bold,
    fontSize: 30,
    letterSpacing: -0.5,
    color: colors.text,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 22,
    color: colors.text,
  },
  section: {
    fontFamily: fonts.semibold,
    fontSize: 17,
    color: colors.text,
  },
  body: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.textSoft,
    lineHeight: 21,
  },
  bodyStrong: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.textSoft,
    lineHeight: 21,
  },
  caption: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.muted,
    lineHeight: 17,
  },
  label: {
    fontFamily: fonts.bold,
    fontSize: 10,
    letterSpacing: 1.15,
    textTransform: "uppercase" as const,
    color: colors.primaryMuted,
  },
};

export const shared = StyleSheet.create({
  /** Full-bleed wash behind the phone column on desktop web. */
  phoneShellOuter: {
    flex: 1,
    width: "100%",
    ...(Platform.OS === "web"
      ? ({
          backgroundColor: colors.bgMuted,
          minHeight: "100vh",
        } as object)
      : {}),
  },
  /** Centered ~430px phone frame on desktop; full width on native. */
  phoneShellInner: {
    flex: 1,
    width: "100%",
    maxWidth: Platform.OS === "web" ? 430 : undefined,
    alignSelf: "center",
    backgroundColor: colors.bgSoft,
    ...(Platform.OS === "web"
      ? ({
          marginLeft: "auto",
          marginRight: "auto",
          borderLeftWidth: StyleSheet.hairlineWidth,
          borderRightWidth: StyleSheet.hairlineWidth,
          borderColor: colors.border,
          overflow: "hidden",
          minHeight: "100vh",
          boxShadow: "0 0 0 1px rgba(15,23,42,0.04), 0 18px 48px rgba(15,23,42,0.08)",
        } as object)
      : {}),
  },
  safe: {
    flex: 1,
    backgroundColor: colors.bgSoft,
    width: "100%",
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
    width: "100%",
  },
  feedScroll: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    // Clear the floating bottom nav only — do not flexGrow to fill the viewport.
    // flexGrow: 1 made short pages (Orders, Account, end of Deals) scroll into a
    // huge empty white region so the screen looked blank at the bottom.
    paddingBottom: 88,
    gap: spacing.md,
    width: "100%",
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.bgSoft,
  },
});
