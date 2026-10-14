import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "inficart.recentProductSearches";
const MAX = 8;

function isBarcode(term: string): boolean {
  return /^\d{8,14}$/.test(term.trim());
}

export async function loadRecentSearches(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const terms = parsed.map((x) => String(x).trim()).filter((x) => Boolean(x) && !isBarcode(x)).slice(0, MAX);
    if (terms.length !== (Array.isArray(parsed) ? parsed.length : 0)) {
      await AsyncStorage.setItem(KEY, JSON.stringify(terms));
    }
    return terms;
  } catch {
    return [];
  }
}

export async function pushRecentSearch(term: string): Promise<string[]> {
  const t = term.trim();
  if (!t || t.length < 2 || isBarcode(t)) return loadRecentSearches();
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