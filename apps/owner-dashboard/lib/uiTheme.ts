export type UiThemeColors = {
  background: string;
  surface: string;
  accent: string;
};

export type UiThemePreset = {
  id: string;
  label: string;
  colors: UiThemeColors;
};

/** Clean light enterprise default (Shopify/Stripe-style admin). */
export const DEFAULT_UI_THEME: UiThemeColors = {
  background: "#F4F6F9",
  surface: "#FFFFFF",
  accent: "#2563EB",
};

/** Previous dark brand defaults — migrate cached copies to the new light default. */
const LEGACY_DARK_DEFAULT: UiThemeColors = {
  background: "#060608",
  surface: "#121114",
  accent: "#D4AF5A",
};

export const UI_THEME_PRESETS: UiThemePreset[] = [
  { id: "enterprise", label: "Enterprise Blue", colors: DEFAULT_UI_THEME },
  {
    id: "slate",
    label: "Slate",
    colors: { background: "#F1F5F9", surface: "#FFFFFF", accent: "#0F172A" },
  },
  {
    id: "forest",
    label: "Forest",
    colors: { background: "#F3F7F4", surface: "#FFFFFF", accent: "#15803D" },
  },
  {
    id: "ocean",
    label: "Ocean",
    colors: { background: "#F0F7FB", surface: "#FFFFFF", accent: "#0369A1" },
  },
  {
    id: "sand",
    label: "Warm Sand",
    colors: { background: "#FAF7F2", surface: "#FFFFFF", accent: "#B45309" },
  },
  {
    id: "dark-gold",
    label: "Dark Gold",
    colors: LEGACY_DARK_DEFAULT,
  },
];

const STORAGE_KEY = "nowastemart:owner-ui-theme";
const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

export function isHexColor(value: string | null | undefined): value is string {
  return typeof value === "string" && HEX_RE.test(value.trim());
}

export function normalizeHex(value: string | null | undefined): string | null {
  if (!isHexColor(value)) return null;
  return value.trim().toUpperCase();
}

function isSameTheme(a: UiThemeColors, b: UiThemeColors) {
  return (
    a.background.toUpperCase() === b.background.toUpperCase() &&
    a.surface.toUpperCase() === b.surface.toUpperCase() &&
    a.accent.toUpperCase() === b.accent.toUpperCase()
  );
}

export function themeFromProfile(profile: {
  uiThemeBackground?: string | null;
  UiThemeBackground?: string | null;
  uiThemeSurface?: string | null;
  UiThemeSurface?: string | null;
  uiThemeAccent?: string | null;
  UiThemeAccent?: string | null;
} | null): UiThemeColors {
  if (!profile) return { ...DEFAULT_UI_THEME };
  const theme = {
    background: normalizeHex(profile.uiThemeBackground ?? profile.UiThemeBackground) ?? DEFAULT_UI_THEME.background,
    surface: normalizeHex(profile.uiThemeSurface ?? profile.UiThemeSurface) ?? DEFAULT_UI_THEME.surface,
    accent: normalizeHex(profile.uiThemeAccent ?? profile.UiThemeAccent) ?? DEFAULT_UI_THEME.accent,
  };
  // Owners who never customized still had the old dark defaults persisted — move them to light.
  if (isSameTheme(theme, LEGACY_DARK_DEFAULT)) return { ...DEFAULT_UI_THEME };
  return theme;
}

export function loadCachedUiTheme(): UiThemeColors | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UiThemeColors>;
    const background = normalizeHex(parsed.background);
    const surface = normalizeHex(parsed.surface);
    const accent = normalizeHex(parsed.accent);
    if (!background || !surface || !accent) return null;
    const theme = { background, surface, accent };
    if (isSameTheme(theme, LEGACY_DARK_DEFAULT)) {
      clearCachedUiTheme();
      return null;
    }
    return theme;
  } catch {
    return null;
  }
}

export function cacheUiTheme(theme: UiThemeColors) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        background: theme.background.toUpperCase(),
        surface: theme.surface.toUpperCase(),
        accent: theme.accent.toUpperCase(),
      })
    );
  } catch {
    // ignore quota / private mode
  }
}

export function clearCachedUiTheme() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace("#", "");
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
}

/** Relative luminance 0–1 (sRGB). */
export function luminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const lin = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function mix(a: string, b: string, t: number): string {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex(A.r + (B.r - A.r) * t, A.g + (B.g - A.g) * t, A.b + (B.b - A.b) * t);
}

function withAlpha(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function deriveTextColors(base: string) {
  const light = luminance(base) > 0.45;
  if (light) {
    return {
      text: "#0F172A",
      textSoft: "#334155",
      muted: "#64748B",
      border: "rgba(15, 23, 42, 0.1)",
      borderStrong: "rgba(15, 23, 42, 0.16)",
      selectionFg: "#0F172A",
    };
  }
  return {
    text: "#F8FAFC",
    textSoft: "#E2E8F0",
    muted: "#94A3B8",
    border: "rgba(255, 255, 255, 0.1)",
    borderStrong: "rgba(255, 255, 255, 0.18)",
    selectionFg: "#F8FAFC",
  };
}

/** Apply 60/30/10 theme to document CSS variables. */
export function applyUiThemeToDocument(theme: UiThemeColors = DEFAULT_UI_THEME) {
  if (typeof document === "undefined") return;

  const background = normalizeHex(theme.background) ?? DEFAULT_UI_THEME.background;
  const surface = normalizeHex(theme.surface) ?? DEFAULT_UI_THEME.surface;
  const accent = normalizeHex(theme.accent) ?? DEFAULT_UI_THEME.accent;
  const lightSurface = luminance(surface) > 0.45;
  const lightBg = luminance(background) > 0.45;
  // Cards/sidebar/forms sit on Surface — primary text must contrast with that.
  const onSurface = deriveTextColors(surface);
  // Page titles/lede sit on Background.
  const onBg = deriveTextColors(background);
  const onAccent = deriveTextColors(accent);
  const accentBright = mix(accent, lightSurface ? "#0F172A" : "#FFFFFF", lightSurface ? 0.12 : 0.28);
  const accentMuted = mix(accent, background, lightBg ? 0.55 : 0.35);
  const root = document.documentElement;

  root.style.setProperty("--theme-60", background);
  root.style.setProperty("--theme-30", surface);
  root.style.setProperty("--theme-10", accent);

  root.style.setProperty("--bg-deep", background);
  root.style.setProperty("--bg-surface-solid", surface);
  root.style.setProperty("--bg-surface", withAlpha(surface, lightSurface ? 0.96 : 0.72));
  root.style.setProperty(
    "--bg-elevated",
    lightSurface ? mix(surface, background, 0.04) : withAlpha(mix(surface, accent, 0.1), 0.92)
  );

  root.style.setProperty("--text", onSurface.text);
  root.style.setProperty("--text-soft", onSurface.textSoft);
  root.style.setProperty("--muted", onSurface.muted);
  root.style.setProperty("--border", onSurface.border);
  root.style.setProperty("--border-strong", onSurface.borderStrong);
  root.style.setProperty("--border-glow", withAlpha(accent, lightSurface ? 0.22 : 0.4));

  root.style.setProperty("--text-on-bg", onBg.text);
  root.style.setProperty("--text-on-bg-soft", onBg.textSoft);
  root.style.setProperty("--muted-on-bg", onBg.muted);
  root.style.setProperty("--text-on-accent", onAccent.text);

  root.style.setProperty("--gold", accent);
  root.style.setProperty("--gold-bright", accentBright);
  root.style.setProperty("--gold-muted", accentMuted);
  root.style.setProperty("--gold-soft", mix(accent, "#FFFFFF", 0.35));
  root.style.setProperty("--gold-dim", withAlpha(accent, lightSurface ? 0.1 : 0.14));
  root.style.setProperty("--gold-dim-strong", withAlpha(accent, lightSurface ? 0.16 : 0.22));

  root.style.setProperty("--accent", accent);
  root.style.setProperty("--accent-2", accentMuted);
  // Semantic status colors — not tied to decorative accent
  root.style.setProperty("--success", lightSurface ? "#15803D" : "#4ADE80");
  root.style.setProperty("--success-dim", withAlpha(lightSurface ? "#15803D" : "#4ADE80", 0.12));
  root.style.setProperty("--error", lightSurface ? "#DC2626" : "#F87171");
  root.style.setProperty("--error-dim", withAlpha(lightSurface ? "#DC2626" : "#F87171", 0.1));

  if (lightSurface) {
    root.style.setProperty("--shadow-soft", "0 1px 2px rgba(15, 23, 42, 0.04), 0 8px 24px rgba(15, 23, 42, 0.06)");
    root.style.setProperty("--shadow-card", "0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 16px rgba(15, 23, 42, 0.05)");
    root.style.setProperty("--shadow-glow", `0 0 0 1px ${withAlpha(accent, 0.08)}`);
    root.style.setProperty("--orb-1", withAlpha(accent, 0.06));
    root.style.setProperty("--orb-2", withAlpha(accent, 0.04));
    root.style.setProperty("--orb-3", withAlpha(accent, 0.03));
  } else {
    root.style.setProperty("--shadow-soft", "0 8px 32px rgba(0, 0, 0, 0.35)");
    root.style.setProperty(
      "--shadow-card",
      "0 16px 48px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.04)"
    );
    root.style.setProperty("--shadow-glow", `0 0 60px ${withAlpha(accent, 0.08)}`);
    root.style.setProperty("--orb-1", withAlpha(accent, 0.22));
    root.style.setProperty("--orb-2", withAlpha(accentMuted, 0.16));
    root.style.setProperty("--orb-3", withAlpha(accentBright, 0.1));
  }

  root.style.setProperty("--selection-bg", withAlpha(accent, lightSurface ? 0.18 : 0.35));
  root.dataset.themeMode = lightSurface ? "light" : "dark";

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", background);
}

export function resetUiThemeToDefault() {
  applyUiThemeToDocument(DEFAULT_UI_THEME);
  clearCachedUiTheme();
}

export function matchingPresetId(theme: UiThemeColors): string | null {
  const bg = theme.background.toUpperCase();
  const sf = theme.surface.toUpperCase();
  const ac = theme.accent.toUpperCase();
  const found = UI_THEME_PRESETS.find(
    (p) =>
      p.colors.background.toUpperCase() === bg &&
      p.colors.surface.toUpperCase() === sf &&
      p.colors.accent.toUpperCase() === ac
  );
  return found?.id ?? null;
}
