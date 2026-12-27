"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "../../../components/layout/PageHeader";
import { apiFetch, getAccessToken } from "../../../lib/api";

function slugify(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

type StoreRow = {
  storeId?: string;
  StoreId?: string;
  name?: string;
  Name?: string;
  storeCode?: string;
  StoreCode?: string;
  city?: string;
  City?: string;
  addressLine1?: string;
  AddressLine1?: string;
  phoneNumber?: string;
  PhoneNumber?: string;
};

type DayHours = {
  day?: string;
  Day?: string;
  closed?: boolean;
  Closed?: boolean;
  open?: string | null;
  Open?: string | null;
  close?: string | null;
  Close?: string | null;
};

type HoursDto = {
  storeId?: string;
  StoreId?: string;
  timeZoneId?: string;
  TimeZoneId?: string;
  days?: DayHours[];
  Days?: DayHours[];
};

type DayEdit = {
  day: string;
  closed: boolean;
  open: string;
  close: string;
};

const TIMEZONES = [
  "Australia/Melbourne",
  "Australia/Sydney",
  "Australia/Brisbane",
  "Australia/Adelaide",
  "Australia/Perth",
  "Australia/Hobart",
  "Australia/Darwin",
  "Pacific/Auckland",
];

const DEFAULT_DAYS: DayEdit[] = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
].map((day) => ({
  day,
  closed: false,
  open: day === "Sunday" ? "09:00" : "08:00",
  close: day === "Sunday" ? "18:00" : "20:00",
}));

function mapDays(raw: DayHours[] | undefined): DayEdit[] {
  if (!raw || raw.length !== 7) return DEFAULT_DAYS.map((d) => ({ ...d }));
  return raw.map((d, i) => ({
    day: d.day ?? d.Day ?? DEFAULT_DAYS[i]!.day,
    closed: Boolean(d.closed ?? d.Closed),
    open: (d.open ?? d.Open ?? DEFAULT_DAYS[i]!.open) || DEFAULT_DAYS[i]!.open,
    close: (d.close ?? d.Close ?? DEFAULT_DAYS[i]!.close) || DEFAULT_DAYS[i]!.close,
  }));
}

export default function StoreSetupPage() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(() => getAccessToken());
  const [existing, setExisting] = useState<StoreRow | null>(null);
  const [name, setName] = useState("");
  const [storeCode, setStoreCode] = useState("");
  const [city, setCity] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [codeTouched, setCodeTouched] = useState(false);

  const [timeZoneId, setTimeZoneId] = useState("Australia/Melbourne");
  const [days, setDays] = useState<DayEdit[]>(DEFAULT_DAYS.map((d) => ({ ...d })));
  const [hoursLoading, setHoursLoading] = useState(false);
  const [hoursSaving, setHoursSaving] = useState(false);
  const [hoursMsg, setHoursMsg] = useState<string | null>(null);
  const [hoursError, setHoursError] = useState<string | null>(null);

  const loadHours = useCallback(async (storeId: string) => {
    setHoursLoading(true);
    setHoursError(null);
    try {
      const res = await apiFetch(`/api/stores/${storeId}/hours`);
      if (!res.ok) {
        setHoursError("Could not load opening hours.");
        return;
      }
      const data = (await res.json()) as HoursDto;
      setTimeZoneId(data.timeZoneId ?? data.TimeZoneId ?? "Australia/Melbourne");
      setDays(mapDays(data.days ?? data.Days));
    } catch {
      setHoursError("Could not load opening hours.");
    } finally {
      setHoursLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = getAccessToken();
    setToken(t);
    if (!t) {
      setChecking(false);
      return;
    }

    apiFetch("/api/stores")
      .then(async (res) => {
        if (!res.ok) return;
        const stores = (await res.json()) as StoreRow[];
        if (stores.length > 0) {
          const store = stores[0] ?? null;
          setExisting(store);
          const id = store?.storeId ?? store?.StoreId;
          if (id) void loadHours(id);
        }
      })
      .finally(() => setChecking(false));
  }, [loadHours]);

  useEffect(() => {
    if (!codeTouched && name) setStoreCode(slugify(name));
  }, [name, codeTouched]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await apiFetch("/api/stores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          storeCode: slugify(storeCode),
          city: city || null,
          addressLine1: addressLine1 || null,
          phoneNumber: phoneNumber || null,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data?.title ?? data?.message ?? `Could not create store (${res.status})`);
        return;
      }

      router.push(`/billing?storeId=${encodeURIComponent(data?.storeId ?? data?.StoreId ?? "")}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not create store.";
      setError(msg === "Failed to fetch" ? "Cannot reach API. Is the backend running?" : msg);
    } finally {
      setLoading(false);
    }
  }

  async function saveHours(storeId: string) {
    setHoursSaving(true);
    setHoursMsg(null);
    setHoursError(null);
    try {
      const res = await apiFetch(`/api/stores/${storeId}/hours`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          timeZoneId,
          days: days.map((d) => ({
            day: d.day,
            closed: d.closed,
            open: d.closed ? null : d.open,
            close: d.closed ? null : d.close,
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setHoursError(data?.title ?? data?.message ?? `Could not save hours (${res.status})`);
        return;
      }
      setTimeZoneId(data.timeZoneId ?? data.TimeZoneId ?? timeZoneId);
      setDays(mapDays(data.days ?? data.Days));
      setHoursMsg("Opening hours saved. Customers will see Open / Closed from these times.");
    } catch {
      setHoursError("Could not save opening hours.");
    } finally {
      setHoursSaving(false);
    }
  }

  if (checking) {
    return (
      <section>
        <PageHeader title="My Store" subtitle="Loading…" />
      </section>
    );
  }

  if (!token) {
    return (
      <section>
        <PageHeader title="My Store" subtitle="Sign in first, then add your store." />
        <div className="toolbar">
          <Link className="btn" href="/register">
            Register
          </Link>
          <Link className="btn-secondary" href="/login">
            Login
          </Link>
        </div>
      </section>
    );
  }

  if (existing) {
    const storeName = existing.name ?? existing.Name ?? "Your store";
    const code = existing.storeCode ?? existing.StoreCode ?? "—";
    const cityLabel = existing.city ?? existing.City;
    const address = existing.addressLine1 ?? existing.AddressLine1;
    const phone = existing.phoneNumber ?? existing.PhoneNumber;
    const storeId = existing.storeId ?? existing.StoreId ?? "";

    return (
      <section>
        <PageHeader
          title="My Store"
          subtitle="Store details, opening hours, billing, and catalog connections."
          actions={
            <Link className="btn-secondary" href="/profile">
              Edit in profile
            </Link>
          }
        />

        <div className="panel">
          <h3>{storeName}</h3>
          <dl className="ops-meta">
            <div>
              <dt>Store code</dt>
              <dd>{code}</dd>
            </div>
            {cityLabel ? (
              <div>
                <dt>City</dt>
                <dd>{cityLabel}</dd>
              </div>
            ) : null}
            {address ? (
              <div>
                <dt>Address</dt>
                <dd>{address}</dd>
              </div>
            ) : null}
            {phone ? (
              <div>
                <dt>Phone</dt>
                <dd>{phone}</dd>
              </div>
            ) : null}
          </dl>
        </div>

        <div className="panel" style={{ marginTop: 16 }}>
          <h3>Opening hours</h3>
          <p className="muted" style={{ marginTop: 0 }}>
            Shown to customers as Open / Closed and today&apos;s hours. Leave a day Closed when you are not trading.
          </p>
          {hoursLoading ? (
            <p className="muted">Loading hours…</p>
          ) : (
            <div style={{ display: "grid", gap: 12 }}>
              <label style={{ display: "grid", gap: 4, maxWidth: 320 }}>
                <span className="muted" style={{ fontSize: 12 }}>
                  Time zone
                </span>
                <select
                  className="input"
                  value={timeZoneId}
                  onChange={(e) => setTimeZoneId(e.target.value)}
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </label>

              <div style={{ display: "grid", gap: 8 }}>
                {days.map((row, idx) => (
                  <div
                    key={row.day}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "110px 90px 1fr 1fr",
                      gap: 8,
                      alignItems: "center",
                    }}
                  >
                    <strong>{row.day}</strong>
                    <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13 }}>
                      <input
                        type="checkbox"
                        checked={row.closed}
                        onChange={(e) => {
                          const next = [...days];
                          next[idx] = { ...row, closed: e.target.checked };
                          setDays(next);
                        }}
                      />
                      Closed
                    </label>
                    <input
                      className="input"
                      type="time"
                      aria-label="Open time"
                      disabled={row.closed}
                      value={row.open}
                      onChange={(e) => {
                        const next = [...days];
                        next[idx] = { ...row, open: e.target.value };
                        setDays(next);
                      }}
                    />
                    <input
                      className="input"
                      type="time"
                      aria-label="Close time"
                      disabled={row.closed}
                      value={row.close}
                      onChange={(e) => {
                        const next = [...days];
                        next[idx] = { ...row, close: e.target.value };
                        setDays(next);
                      }}
                    />
                  </div>
                ))}
              </div>

              <div className="toolbar" style={{ position: "static" }}>
                <button
                  className="btn"
                  type="button"
                  disabled={hoursSaving || !storeId}
                  onClick={() => void saveHours(storeId)}
                >
                  {hoursSaving ? "Saving…" : "Save opening hours"}
                </button>
              </div>
              {hoursMsg ? <div className="success">{hoursMsg}</div> : null}
              {hoursError ? <div className="error">{hoursError}</div> : null}
            </div>
          )}
        </div>

        <div className="toolbar" style={{ position: "static" }}>
          <Link className="btn-secondary" href="/profile">
            Profile &amp; logo
          </Link>
          <Link className="btn-secondary" href={`/billing?storeId=${encodeURIComponent(storeId)}`}>
            Billing
          </Link>
          <Link className="btn-secondary" href="/integrations">
            WooCommerce
          </Link>
          <Link className="btn-secondary" href="/orders">
            Orders &amp; delivery
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section>
      <PageHeader
        title="My Store"
        subtitle="Add your supermarket location. One store per owner account."
      />

      <form className="panel" onSubmit={onSubmit} style={{ maxWidth: 560 }}>
        <h3>Create store</h3>
        <div style={{ display: "grid", gap: 10 }}>
          <input
            className="input"
            placeholder="Store name (e.g. Superrmart Parramatta)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <input
            className="input"
            placeholder="Store code (e.g. parramatta)"
            value={storeCode}
            onChange={(e) => {
              setCodeTouched(true);
              setStoreCode(e.target.value);
            }}
            required
          />
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            Unique short id (lowercase, hyphens). Used for WooCommerce routing and POS.
          </p>
          <input className="input" placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} />
          <input
            className="input"
            placeholder="Street address"
            value={addressLine1}
            onChange={(e) => setAddressLine1(e.target.value)}
          />
          <input
            className="input"
            placeholder="Phone (optional)"
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
          />

          <button className="btn" type="submit" disabled={loading || !name || !storeCode}>
            {loading ? "Creating…" : "Create store"}
          </button>

          {error ? <div className="error">{error}</div> : null}
        </div>
      </form>
    </section>
  );
}
