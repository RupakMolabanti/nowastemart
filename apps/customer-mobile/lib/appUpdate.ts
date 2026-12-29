import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import * as Application from "expo-application";
import { resilientFetch } from "./network";

const API = process.env.EXPO_PUBLIC_API_BASE_URL ?? "https://api.nowastemart.com";

export type RequiredUpdate = {
  storeUrl: string;
};

function installedBuild(): number | null {
  const raw = Application.nativeBuildVersion;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function readNumber(body: Record<string, unknown>, camel: string, pascal: string): number {
  const value = Number(body[camel] ?? body[pascal] ?? 0);
  return Number.isFinite(value) ? value : 0;
}

function readText(body: Record<string, unknown>, camel: string, pascal: string): string {
  return String(body[camel] ?? body[pascal] ?? "").trim();
}

/** Returns the store link when this install is behind the required build. Null means stay open. */
export async function fetchRequiredUpdate(): Promise<RequiredUpdate | null> {
  if (Platform.OS !== "android" && Platform.OS !== "ios") return null;

  const installed = installedBuild();
  if (installed == null) return null;

  const res = await resilientFetch(`${API}/api/customer/app/required-version`);
  if (!res.ok) throw new Error(`Version check failed (${res.status})`);

  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) throw new Error("Version check returned no details.");

  const minimum =
    Platform.OS === "android"
      ? readNumber(body, "androidMinimumVersionCode", "AndroidMinimumVersionCode")
      : readNumber(body, "iosMinimumBuildNumber", "IosMinimumBuildNumber");
  if (minimum <= 0 || installed >= minimum) return null;

  const storeUrl =
    Platform.OS === "android"
      ? readText(body, "androidStoreUrl", "AndroidStoreUrl")
      : readText(body, "iosStoreUrl", "IosStoreUrl");
  if (!storeUrl) return null;

  return { storeUrl };
}

/**
 * Blocks the store apps when the server says this build is too old.
 * A failed or offline check leaves the app open.
 * Checkout stays usable; the update screen appears after that flow ends.
 */
export function useForceUpdate(checkoutActive: boolean) {
  const [required, setRequired] = useState<RequiredUpdate | null>(null);
  const [knownOutdated, setKnownOutdated] = useState(false);
  const checkoutActiveRef = useRef(checkoutActive);
  checkoutActiveRef.current = checkoutActive;

  const check = useCallback(async () => {
    if (Platform.OS === "web") return;
    try {
      const next = await fetchRequiredUpdate();
      if (next) {
        setKnownOutdated(true);
        setRequired(next);
        return;
      }
      setKnownOutdated(false);
      setRequired(null);
    } catch {
      // Offline or the version check failed. Keep the last known result.
    }
  }, []);

  useEffect(() => {
    void check();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void check();
    });
    return () => sub.remove();
  }, [check]);

  const blocking = Boolean(required) && knownOutdated && !checkoutActive;
  return { blocking, storeUrl: required?.storeUrl ?? null, recheck: check };
}
