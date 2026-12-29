/**
 * Lightweight crash reporting: buffers recent errors and optionally posts to a webhook.
 * Set EXPO_PUBLIC_CRASH_WEBHOOK_URL to receive reports (e.g. a logging endpoint).
 */
type CrashPayload = {
  message: string;
  stack?: string;
  at: string;
  screen?: string;
};

const recent: CrashPayload[] = [];
const WEBHOOK = process.env.EXPO_PUBLIC_CRASH_WEBHOOK_URL;

export function reportCrash(error: unknown, context?: { screen?: string }) {
  const message = error instanceof Error ? error.message : String(error ?? "Unknown error");
  const stack = error instanceof Error ? error.stack : undefined;
  const payload: CrashPayload = {
    message,
    stack,
    at: new Date().toISOString(),
    screen: context?.screen,
  };
  recent.push(payload);
  if (recent.length > 30) recent.shift();

  if (__DEV__) {
    console.error("[crash]", payload);
  }

  if (WEBHOOK) {
    void fetch(WEBHOOK, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => {
      // Never throw from crash reporter.
    });
  }
}

export function getRecentCrashes() {
  return [...recent];
}

export function installGlobalErrorHandlers() {
  const ErrorUtils = (globalThis as { ErrorUtils?: { getGlobalHandler?: () => unknown; setGlobalHandler?: (h: (e: unknown, isFatal?: boolean) => void) => void } }).ErrorUtils;
  if (!ErrorUtils?.getGlobalHandler || !ErrorUtils.setGlobalHandler) return;

  const previous = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((error, isFatal) => {
    reportCrash(error, { screen: isFatal ? "fatal" : "js" });
    if (typeof previous === "function") {
      (previous as (e: unknown, isFatal?: boolean) => void)(error, isFatal);
    }
  });
}
