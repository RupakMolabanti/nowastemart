import NetInfo from "@react-native-community/netinfo";
import { Platform } from "react-native";

export class NetworkError extends Error {
  constructor(
    message: string,
    public kind: "offline" | "timeout" | "server" | "unknown" = "unknown"
  ) {
    super(message);
    this.name = "NetworkError";
  }
}

export async function isOnline(): Promise<boolean> {
  if (Platform.OS === "web") {
    return typeof navigator === "undefined" || navigator.onLine !== false;
  }
  try {
    // NetInfo.fetch() can hang on some devices — never block requests forever.
    const state = await Promise.race([
      NetInfo.fetch(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
    ]);
    if (!state) return true;
    if (state.isConnected === false) return false;
    // null/undefined means unknown — do not treat as offline
    if (state.isInternetReachable === false) return false;
    return true;
  } catch {
    return true;
  }
}

export function describeHttpError(status: number, fallback?: string): string {
  if (status === 0) return "No internet connection. Check Wi‑Fi or mobile data.";
  if (status === 404) return fallback ?? "Not found.";
  if (status === 408 || status === 504) return "The request timed out. Try again on a stronger connection.";
  if (status === 429 || status === 503) {
    return "Too many requests — wait about a minute, then try again. If you were stuck on a failed session, refresh the page first.";
  }
  if (status >= 500) return "Server unavailable right now. Please try again shortly.";
  return fallback ?? `Request failed (${status}).`;
}

export function describeCaughtError(err: unknown): string {
  if (err instanceof NetworkError) return err.message;
  const message = err instanceof Error ? err.message : String(err ?? "");
  const lower = message.toLowerCase();
  if (lower.includes("network request failed") || lower.includes("failed to fetch")) {
    return "Could not reach the server. If you are on the web, this is often a CORS block — use Expo Go on a phone, or wait for localhost to be allowed on the API.";
  }
  if (lower.includes("aborted") || lower.includes("timeout")) {
    return "The request timed out. Try again on a stronger connection.";
  }
  return message || "Something went wrong. Please try again.";
}

/** Fetch with offline check + timeout. Throws NetworkError on failure. */
export async function resilientFetch(
  input: string,
  init: RequestInit = {},
  timeoutMs = 20000
): Promise<Response> {
  const online = await isOnline();
  if (!online) {
    throw new NetworkError("No internet connection. Check Wi‑Fi or mobile data.", "offline");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(input, { ...init, signal: controller.signal });
    return response;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new NetworkError("The request timed out. Try again on a stronger connection.", "timeout");
    }
    throw new NetworkError(describeCaughtError(err), "unknown");
  } finally {
    clearTimeout(timer);
  }
}
