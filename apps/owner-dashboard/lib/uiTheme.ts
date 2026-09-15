export type UiThemeMode = "light" | "dark";

export type UiThemeColors = {
  background: string;
  surface: string;
  accent: string;
};

export type UiThemeModeDef = {
  id: UiThemeMode;
  label: string;
  background: string;
  surface: string;
};

export type UiAccentPreset = {
  id: string;
  label: string;
  accent: string;
};

/** Fixed light primary palette (background + surface). */
export const LIGHT_MODE: UiThemeModeDef = {
  id: "light",
  label: "Light",
  background: "#F4F6F9",
  surface: "#FFFFFF",
};

/** Fixed dark primary palette (background + surface). */
export const DARK_MODE: UiThemeModeDef = {
  id: "dark",
  label: "Dark",
  background: "#0B0F14",
  surface: "#151A22",
};

export const THEME_MODES: UiThemeModeDef[] = [LIGHT_MODE, DARK_MODE];

/** Default accent shared across modes unless the owner customizes it. */
export const DEFAULT_ACCENT = "#2563EB";

export const ACCENT_PRESETS: UiAccentPreset[] = [
  { id: "blue", label: "Blue", accent: DEFAULT_ACCENT },
  { id: "slate", label: "Slate", accent: "#64748B" },
  { id: "forest", label: "Forest", accent: "#15803D" },
  { id: "ocean", label: "Ocean", accent: "#0369A1" },
  { id: "amber", label: "Amber", accent: "#B45309" },
  { id: "violet", label: "Violet", accent: "#7C3AED" },
  { id: "gold", label: "Gold", accent: "#D4AF5A" },
];

export const DEFAULT_UI_THEME: UiThemeColors = {
  background: LIGHT_MODE.background,
  surface: LIGHT_MODE.surface,
  accent: DEFAULT_ACCENT,
};

/** Previous dark brand defaults — migrate cached copies to the new light default. */
const LEGACY_DARK_DEFAULT: UiThemeColors = {
  background: "#060608",
  surface: "#121114",
  accent: "#D4AF5A",
};

/** @deprecated Prefer THEME_MODES + ACCENT_PRESETS. Kept for any leftover imports. */
export const UI_THEME_PRESETS = [
  { id: "light", label: "Light", colors: DEFAULT_UI_THEME },
  {
    id: "dark",
    label: "Dark",
    colors: {
      background: DARK_MODE.background,
      surface: DARK_MODE.surface,
      accent: DEFAULT_ACCENT,
    },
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

export function modePalette(mode: UiThemeMode): Pick<UiThemeColors, "background" | "surface"> {
  const def = mode === "dark" ? DARK_MODE : LIGHT_MODE;
  return { background: def.background, surface: def.surface };
}

/** Build a full theme from locked mode primaries + custom accent. */
export function resolveTheme(mode: UiThemeMode, accent: string): UiThemeColors {
  const palette = modePalette(mode);
  return {
    background: palette.background,
    surface: palette.surface,
    accent: normalizeHex(accent) ?? DEFAULT_ACCENT,
  };
}

/** Infer light/dark from stored background (legacy profiles may have custom bg). */
export function inferThemeMode(theme: Pick<UiThemeColors, "background" | "surface">): UiThemeMode {
  const bg = normalizeHex(theme.background);
  const sf = normalizeHex(theme.surface);
  if (bg === DARK_MODE.background.toUpperCase() || sf === DARK_MODE.surface.toUpperCase()) {
    return "dark";
  }
  if (bg === LIGHT_MODE.background.toUpperCase() || sf === LIGHT_MODE.surface.toUpperCase()) {
    return "light";
  }
  // Fallback: luminance of background
  if (bg && luminance(bg) < 0.45) return "dark";
  return "light";
}

/** Force mode primaries; keep only the accent from stored/custom colors. */
export function normalizeToModeTheme(theme: UiThemeColors): UiThemeColors {
  const mode = inferThemeMode(theme);
  return resolveTheme(mode, theme.accent);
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
  const stored = {
    background: normalizeHex(profile.uiThemeBackground ?? profile.UiThemeBackground) ?? DEFAULT_UI_THEME.background,
    surface: normalizeHex(profile.uiThemeSurface ?? profile.UiThemeSurface) ?? DEFAULT_UI_THEME.surface,
    accent: normalizeHex(profile.uiThemeAccent ?? profile.UiThemeAccent) ?? DEFAULT_UI_THEME.accent,
  };
  // Owners who never customized still had the old dark defaults persisted — move them to light.
  if (isSameTheme(stored, LEGACY_DARK_DEFAULT)) return { ...DEFAULT_UI_THEME };
  return normalizeToModeTheme(stored);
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
    return normalizeToModeTheme(theme);
  } catch {
    return null;
  }
}

export function cacheUiTheme(theme: UiThemeColors) {
  if (typeof window === "undefined") return;
  const normalized = normalizeToModeTheme(theme);
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        background: normalized.background.toUpperCase(),
        surface: normalized.surface.toUpperCase(),
        accent: normalized.accent.toUpperCase(),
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

/**
 * Fixed semantic status colors per mode.
 * Never derived from the owner's accent — accent is interactive chrome only.
 */
export const SEMANTIC_COLORS = {
  light: {
    success: "#15803D",
    warning: "#B45309",
    error: "#DC2626",
    info: "#0369A1",
  },
  dark: {
    success: "#4ADE80",
    warning: "#FBBF24",
    error: "#F87171",
    info: "#38BDF8",
  },
} as const;

function applySemanticColors(root: HTMLElement, mode: UiThemeMode) {
  const palette = SEMANTIC_COLORS[mode];
  root.style.setProperty("--success", palette.success);
  root.style.setProperty("--success-dim", withAlpha(palette.success, mode === "light" ? 0.12 : 0.16));
  root.style.setProperty("--warning", palette.warning);
  root.style.setProperty("--warning-dim", withAlpha(palette.warning, mode === "light" ? 0.12 : 0.16));
  root.style.setProperty("--error", palette.error);
  root.style.setProperty("--error-dim", withAlpha(palette.error, mode === "light" ? 0.1 : 0.14));
  root.style.setProperty("--info", palette.info);
  root.style.setProperty("--info-dim", withAlpha(palette.info, mode === "light" ? 0.12 : 0.16));
}

/** Apply 60/30/10 theme to document CSS variables. */
export function applyUiThemeToDocument(theme: UiThemeColors = DEFAULT_UI_THEME) {
  if (typeof document === "undefined") return;

  const normalized = normalizeToModeTheme(theme);
  const background = normalized.background;
  const surface = normalized.surface;
  const accent = normalized.accent;
  const mode = inferThemeMode(normalized);
  const lightSurface = mode === "light";
  const lightBg = mode === "light";
  const onSurface = deriveTextColors(surface);
  const onBg = deriveTextColors(background);
  // Text on accent buttons: prefer white/dark for contrast, not status colors.
  const onAccent =
    luminance(accent) > 0.55
      ? { text: "#0F172A" }
      : { text: "#FFFFFF" };
  const accentBright = mix(accent, lightSurface ? "#0F172A" : "#FFFFFF", lightSurface ? 0.12 : 0.28);
  const accentMuted = mix(accent, background, lightBg ? 0.55 : 0.35);
  const root = document.documentElement;

  root.style.setProperty("--theme-60", background);
  root.style.setProperty("--theme-30", surface);
  root.style.setProperty("--theme-10", accent);

  root.style.setProperty("--bg-deep", background);
  root.style.setProperty("--bg-surface-solid", surface);
  root.style.setProperty("--bg-surface", withAlpha(surface, lightSurface ? 0.96 : 0.72));
  // Elevated surfaces stay neutral — do not tint with accent (interactive only).
  root.style.setProperty(
    "--bg-elevated",
    lightSurface ? mix(surface, background, 0.06) : mix(surface, "#FFFFFF", 0.04)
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

  // Legacy --gold* aliases map to accent (interactive chrome), not brand gold.
  root.style.setProperty("--gold", accent);
  root.style.setProperty("--gold-bright", accentBright);
  root.style.setProperty("--gold-muted", accentMuted);
  root.style.setProperty("--gold-soft", mix(accent, "#FFFFFF", 0.35));
  root.style.setProperty("--gold-dim", withAlpha(accent, lightSurface ? 0.1 : 0.14));
  root.style.setProperty("--gold-dim-strong", withAlpha(accent, lightSurface ? 0.16 : 0.22));

  root.style.setProperty("--accent", accent);
  root.style.setProperty("--accent-2", accentMuted);
  root.style.setProperty("--accent-bright", accentBright);
  root.style.setProperty("--accent-dim", withAlpha(accent, lightSurface ? 0.1 : 0.14));
  root.style.setProperty("--accent-dim-strong", withAlpha(accent, lightSurface ? 0.16 : 0.22));

  applySemanticColors(root, mode);

  if (lightSurface) {
    root.style.setProperty("--shadow-soft", "0 1px 2px rgba(15, 23, 42, 0.04), 0 8px 24px rgba(15, 23, 42, 0.06)");
    root.style.setProperty("--shadow-card", "0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 16px rgba(15, 23, 42, 0.05)");
    root.style.setProperty("--shadow-glow", `0 0 0 1px ${withAlpha(accent, 0.08)}`);
    root.style.setProperty("--orb-1", withAlpha(accent, 0.05));
    root.style.setProperty("--orb-2", withAlpha(accent, 0.03));
    root.style.setProperty("--orb-3", withAlpha(accent, 0.02));
  } else {
    root.style.setProperty("--shadow-soft", "0 8px 32px rgba(0, 0, 0, 0.35)");
    root.style.setProperty(
      "--shadow-card",
      "0 16px 48px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.04)"
    );
    root.style.setProperty("--shadow-glow", `0 0 60px ${withAlpha(accent, 0.08)}`);
    root.style.setProperty("--orb-1", withAlpha(accent, 0.18));
    root.style.setProperty("--orb-2", withAlpha(accentMuted, 0.12));
    root.style.setProperty("--orb-3", withAlpha(accentBright, 0.08));
  }

  root.style.setProperty("--selection-bg", withAlpha(accent, lightSurface ? 0.18 : 0.35));
  root.dataset.themeMode = mode;

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", background);
}

export function resetUiThemeToDefault() {
  applyUiThemeToDocument(DEFAULT_UI_THEME);
  clearCachedUiTheme();
}

export function matchingAccentPresetId(accent: string): string | null {
  const ac = accent.toUpperCase();
  const found = ACCENT_PRESETS.find((p) => p.accent.toUpperCase() === ac);
  return found?.id ?? null;
}

/** @deprecated Use inferThemeMode + matchingAccentPresetId. */
export function matchingPresetId(theme: UiThemeColors): string | null {
  return inferThemeMode(theme);
}
