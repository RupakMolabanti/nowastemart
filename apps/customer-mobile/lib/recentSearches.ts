import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "inficart.recentProductSearches";
const MAX = 8;

export async function loadRecentSearches(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((x) => String(x).trim()).filter(Boolean).slice(0, MAX);
  } catch {
    return [];
  }
}

export async function pushRecentSearch(term: string): Promise<string[]> {
  const t = term.trim();
  if (!t || t.length < 2) return loadRecentSearches();
  const prev = await loadRecentSearches();
  const next = [t, ...prev.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, MAX);
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
}

export async function clearRecentSearches(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}