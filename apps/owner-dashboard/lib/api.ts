const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? "https://api.nowastemart.com";

type AuthResponse = {
  accessToken?: string;
  AccessToken?: string;
  refreshToken?: string;
  RefreshToken?: string;
  role?: string;
  Role?: string;
  email?: string;
  Email?: string;
  userId?: string;
  UserId?: string;
};

export const AUTH_CHANGED_EVENT = "owner-auth-changed";

function notifyAuthChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
}

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("accessToken");
}

export function isAuthenticated(): boolean {
  return !!getAccessToken();
}

export function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("refreshToken");
}

export function setTokens(auth: AuthResponse) {
  const accessToken = auth.accessToken ?? auth.AccessToken;
  const refreshToken = auth.refreshToken ?? auth.RefreshToken;
  const role = auth.role ?? auth.Role;
  const email = auth.email ?? auth.Email;

  if (accessToken) localStorage.setItem("accessToken", accessToken);
  if (refreshToken) localStorage.setItem("refreshToken", refreshToken);
  if (role) localStorage.setItem("userRole", role);
  if (email) localStorage.setItem("userEmail", email);

  notifyAuthChanged();
}

export function clearTokens() {
  localStorage.removeItem("accessToken");
  localStorage.removeItem("refreshToken");
  localStorage.removeItem("userRole");
  localStorage.removeItem("userEmail");
  notifyAuthChanged();
}

/** One shared refresh so parallel 401s don't each rotate/revoke the same refresh token. */
let refreshInFlight: Promise<boolean> | null = null;

async function tryRefreshSession(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      const refreshToken = getRefreshToken();
      if (!refreshToken) return false;

      try {
        const refreshRes = await fetch(`${API}/api/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        });

        if (refreshRes.status === 401 || refreshRes.status === 403) {
          clearTokens();
          return false;
        }

        // Network / rate-limit / 5xx: keep tokens so the user is not logged out for a blip.
        if (!refreshRes.ok) return false;

        const refreshed = (await refreshRes.json()) as AuthResponse;
        setTokens(refreshed);
        return true;
      } catch {
        return false;
      } finally {
        refreshInFlight = null;
      }
    })();
  }

  return refreshInFlight;
}

/** Flatten ASP.NET / FluentValidation error payloads into one readable string. */
export function formatApiError(body: Record<string, unknown>, fallback = "Request failed."): string {
  const err = body.errors ?? body.Errors;
  if (Array.isArray(err) && err.length > 0) {
    return err.map(String).join(" ");
  }
  if (err && typeof err === "object") {
    const messages = Object.entries(err as Record<string, unknown>).flatMap(([field, value]) => {
      if (Array.isArray(value)) return value.map((msg) => `${field}: ${String(msg)}`);
      if (value != null) return [`${field}: ${String(value)}`];
      return [];
    });
    if (messages.length > 0) return messages.join(" ");
  }
  const title = body.title ?? body.Title;
  return typeof title === "string" && title.length > 0 ? title : fallback;
}

export async function apiFetch(path: string, init: RequestInit = {}, retry = true): Promise<Response> {
  const token = getAccessToken();

  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string>),
  };

  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API}${path}`, {
    ...init,
    headers,
  });

  if (res.status === 402 && typeof window !== "undefined") {
    const body = await res
      .clone()
      .json()
      .catch(() => null) as {
      code?: string;
      storeId?: string;
      requiredPlan?: string;
      currentPlan?: string;
    } | null;
    if (body?.code === "subscription_required") {
      const params = new URLSearchParams();
      if (body.storeId) params.set("storeId", body.storeId);
      if (body.requiredPlan) params.set("requiredPlan", body.requiredPlan);
      const qs = params.toString() ? `?${params}` : "";
      if (!window.location.pathname.startsWith("/billing")) {
        window.location.assign(`/billing${qs}`);
      }
    }
  }

  if (res.status !== 401 || !retry) return res;

  if (!getRefreshToken()) return res;

  const refreshed = await tryRefreshSession();
  if (!refreshed) return res;

  return apiFetch(path, init, false);
}
