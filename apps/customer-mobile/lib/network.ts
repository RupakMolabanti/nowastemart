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

/** Default wait before aborting. Cold Azure starts can exceed 20s. */
export const DEFAULT_FETCH_TIMEOUT_MS = 45000;

const TIMEOUT_MESSAGE =
  "The server is taking too long to respond. Please wait a moment and try again — this is usually not your connection.";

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
  if (status === 408 || status === 504) return TIMEOUT_MESSAGE;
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
    return TIMEOUT_MESSAGE;
  }
  return message || "Something went wrong. Please try again.";
}

/** Fetch with offline check + timeout. Throws NetworkError on failure. */
export async function resilientFetch(
  input: string,
  init: RequestInit = {},
  timeoutMs = DEFAULT_FETCH_TIMEOUT_MS
): Promise<Response> {
  const online = await isOnline();
  if (!online) {
    throw new NetworkError("No internet connection. Check Wi‑Fi or mobile data.", "offline");
  }

  const method = (init.method ?? "GET").toUpperCase();
  const canRetry = method === "GET" || method === "HEAD";
  let lastError: unknown;

  for (let attempt = 0; attempt < (canRetry ? 2 : 1); attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(input, { ...init, signal: controller.signal });
      return response;
    } catch (err) {
      lastError = err;
      const timedOut = err instanceof Error && err.name === "AbortError";
      if (timedOut && canRetry && attempt === 0) {
        // One quiet retry — often the first hit after idle wakes Azure.
        await new Promise((r) => setTimeout(r, 600));
        continue;
      }
      if (timedOut) {
        throw new NetworkError(TIMEOUT_MESSAGE, "timeout");
      }
      throw new NetworkError(describeCaughtError(err), "unknown");
    } finally {
      clearTimeout(timer);
    }
  }

  throw new NetworkError(describeCaughtError(lastError), "timeout");
}
