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

export const DEFAULT_UI_THEME: UiThemeColors = {
  background: "#060608",
  surface: "#121114",
  accent: "#D4AF5A",
};

export const UI_THEME_PRESETS: UiThemePreset[] = [
  { id: "nowastemart", label: "NoWasteMart Gold", colors: DEFAULT_UI_THEME },
  {
    id: "forest",
    label: "Forest",
    colors: { background: "#0B1210", surface: "#15201B", accent: "#6FBF8B" },
  },
  {
    id: "ocean",
    label: "Ocean",
    colors: { background: "#070B12", surface: "#121A28", accent: "#5BA4D9" },
  },
  {
    id: "sand",
    label: "Sand",
    colors: { background: "#161310", surface: "#241F1A", accent: "#C4A574" },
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

export function themeFromProfile(profile: {
  uiThemeBackground?: string | null;
  UiThemeBackground?: string | null;
  uiThemeSurface?: string | null;
  UiThemeSurface?: string | null;
  uiThemeAccent?: string | null;
  UiThemeAccent?: string | null;
} | null): UiThemeColors {
  if (!profile) return { ...DEFAULT_UI_THEME };
  return {
    background: normalizeHex(profile.uiThemeBackground ?? profile.UiThemeBackground) ?? DEFAULT_UI_THEME.background,
    surface: normalizeHex(profile.uiThemeSurface ?? profile.UiThemeSurface) ?? DEFAULT_UI_THEME.surface,
    accent: normalizeHex(profile.uiThemeAccent ?? profile.UiThemeAccent) ?? DEFAULT_UI_THEME.accent,
  };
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
    return { background, surface, accent };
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
      text: "#1A1814",
      textSoft: "#3D3830",
      muted: "#5C564C",
      border: "rgba(26, 24, 20, 0.14)",
      borderStrong: "rgba(26, 24, 20, 0.24)",
      selectionFg: "#1A1814",
    };
  }
  return {
    text: "#F7F4EE",
    textSoft: "#D4CFC4",
    muted: "#B0A99C",
    border: "rgba(255, 255, 255, 0.1)",
    borderStrong: "rgba(255, 255, 255, 0.18)",
    selectionFg: "#F7F4EE",
  };
}

/** Apply 60/30/10 theme to document CSS variables. */
export function applyUiThemeToDocument(theme: UiThemeColors = DEFAULT_UI_THEME) {
  if (typeof document === "undefined") return;

  const background = normalizeHex(theme.background) ?? DEFAULT_UI_THEME.background;
  const surface = normalizeHex(theme.surface) ?? DEFAULT_UI_THEME.surface;
  const accent = normalizeHex(theme.accent) ?? DEFAULT_UI_THEME.accent;
  // Cards/sidebar/forms sit on Surface — primary text must contrast with that.
  const onSurface = deriveTextColors(surface);
  // Page titles/lede sit on Background.
  const onBg = deriveTextColors(background);
  const onAccent = deriveTextColors(accent);
  const accentBright = mix(accent, "#FFFFFF", 0.28);
  const accentMuted = mix(accent, background, 0.35);
  const root = document.documentElement;

  root.style.setProperty("--theme-60", background);
  root.style.setProperty("--theme-30", surface);
  root.style.setProperty("--theme-10", accent);

  root.style.setProperty("--bg-deep", background);
  root.style.setProperty("--bg-surface-solid", surface);
  root.style.setProperty("--bg-surface", withAlpha(surface, 0.72));
  root.style.setProperty("--bg-elevated", withAlpha(mix(surface, accent, 0.1), 0.92));

  root.style.setProperty("--text", onSurface.text);
  root.style.setProperty("--text-soft", onSurface.textSoft);
  root.style.setProperty("--muted", onSurface.muted);
  root.style.setProperty("--border", onSurface.border);
  root.style.setProperty("--border-strong", onSurface.borderStrong);
  root.style.setProperty("--border-glow", withAlpha(accent, 0.4));

  root.style.setProperty("--text-on-bg", onBg.text);
  root.style.setProperty("--text-on-bg-soft", onBg.textSoft);
  root.style.setProperty("--muted-on-bg", onBg.muted);
  root.style.setProperty("--text-on-accent", onAccent.text);

  root.style.setProperty("--gold", accent);
  root.style.setProperty("--gold-bright", accentBright);
  root.style.setProperty("--gold-muted", accentMuted);
  root.style.setProperty("--gold-soft", mix(accent, accentBright, 0.35));
  root.style.setProperty("--gold-dim", withAlpha(accent, 0.14));
  root.style.setProperty("--gold-dim-strong", withAlpha(accent, 0.22));

  root.style.setProperty("--accent", accent);
  root.style.setProperty("--accent-2", accentMuted);
  root.style.setProperty("--success", accentBright);
  root.style.setProperty("--success-dim", withAlpha(accent, 0.14));
  root.style.setProperty("--error", accentBright);
  root.style.setProperty("--error-dim", withAlpha(accent, 0.1));
  root.style.setProperty("--shadow-glow", `0 0 60px ${withAlpha(accent, 0.08)}`);

  root.style.setProperty("--orb-1", withAlpha(accent, 0.22));
  root.style.setProperty("--orb-2", withAlpha(accentMuted, 0.16));
  root.style.setProperty("--orb-3", withAlpha(accentBright, 0.1));
  root.style.setProperty("--selection-bg", withAlpha(accent, 0.35));

  // theme-color for mobile chrome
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
