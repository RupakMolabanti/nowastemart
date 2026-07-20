import NetInfo from "@react-native-community/netinfo";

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
  const state = await NetInfo.fetch();
  return state.isConnected !== false && state.isInternetReachable !== false;
}

export function describeHttpError(status: number, fallback?: string): string {
  if (status === 0) return "No internet connection. Check Wi‑Fi or mobile data.";
  if (status === 404) return fallback ?? "Not found.";
  if (status === 408 || status === 504) return "The request timed out. Try again on a stronger connection.";
  if (status >= 500) return "Server unavailable right now. Please try again shortly.";
  return fallback ?? `Request failed (${status}).`;
}

export function describeCaughtError(err: unknown): string {
  if (err instanceof NetworkError) return err.message;
  const message = err instanceof Error ? err.message : String(err ?? "");
  const lower = message.toLowerCase();
  if (lower.includes("network request failed") || lower.includes("failed to fetch")) {
    return "No internet connection. Check Wi‑Fi or mobile data.";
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
