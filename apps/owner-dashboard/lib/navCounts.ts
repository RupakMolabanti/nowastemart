"use client";

import { useEffect, useState } from "react";

export type NavCountKey = "orders" | "enquiries" | "alerts";
export type NavCounts = Partial<Record<NavCountKey, number>>;

const NAV_COUNTS_EVENT = "nav-counts-changed";
const REFRESH_EVENT = "nav-counts-refresh";

let current: NavCounts = {};

export function setNavCount(key: NavCountKey, value: number | undefined) {
  if (current[key] === value) return;
  current = { ...current, [key]: value };
  window.dispatchEvent(new Event(NAV_COUNTS_EVENT));
}

export function clearNavCounts() {
  current = {};
  window.dispatchEvent(new Event(NAV_COUNTS_EVENT));
}

/** Ask the poller to refetch counts now, e.g. after marking alerts read or replying to an inquiry. */
export function requestNavCountsRefresh() {
  window.dispatchEvent(new Event(REFRESH_EVENT));
}

export function onNavCountsRefresh(handler: () => void) {
  window.addEventListener(REFRESH_EVENT, handler);
  return () => window.removeEventListener(REFRESH_EVENT, handler);
}

export function useNavCounts(): NavCounts {
  const [counts, setCounts] = useState<NavCounts>(current);
  useEffect(() => {
    const update = () => setCounts(current);
    update();
    window.addEventListener(NAV_COUNTS_EVENT, update);
    return () => window.removeEventListener(NAV_COUNTS_EVENT, update);
  }, []);
  return counts;
}
