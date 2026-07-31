"use client";

import { useEffect } from "react";
import {
  AUTH_CHANGED_EVENT,
  apiFetch,
  getAccessToken,
} from "../../lib/api";
import {
  applyUiThemeToDocument,
  cacheUiTheme,
  DEFAULT_UI_THEME,
  loadCachedUiTheme,
  resetUiThemeToDefault,
  themeFromProfile,
} from "../../lib/uiTheme";

/**
 * Applies cached theme immediately when signed in, then syncs from profile.
 * Logged-out screens always use brand defaults (no leftover owner theme).
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    if (getAccessToken()) {
      const cached = loadCachedUiTheme();
      applyUiThemeToDocument(cached ?? DEFAULT_UI_THEME);
    } else {
      resetUiThemeToDefault();
    }

    async function syncFromProfile() {
      if (!getAccessToken()) {
        resetUiThemeToDefault();
        return;
      }

      const res = await apiFetch("/api/profile");
      if (!res.ok) return;
      const profile = (await res.json()) as Record<string, unknown>;
      const theme = themeFromProfile(profile as Parameters<typeof themeFromProfile>[0]);
      applyUiThemeToDocument(theme);
      cacheUiTheme(theme);
    }

    void syncFromProfile();

    function onAuthChanged() {
      if (!getAccessToken()) {
        resetUiThemeToDefault();
        return;
      }
      void syncFromProfile();
    }

    window.addEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
  }, []);

  return <>{children}</>;
}