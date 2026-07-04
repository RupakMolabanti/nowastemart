type ProductLike = {
  name?: string;
  Name?: string;
  barcode?: string;
  Barcode?: string;
  stockCode?: string;
  StockCode?: string;
  stockOnHand?: number;
  StockOnHand?: number;
};

export function normalizeProductName(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function productPickScore(p: ProductLike) {
  let score = 0;
  if (p.barcode ?? p.Barcode) score += 8;
  if (p.stockCode ?? p.StockCode) score += 4;
  score += Math.max(p.stockOnHand ?? p.StockOnHand ?? 0, 0);
  return score;
}

export function dedupeProductsByName<T extends ProductLike>(items: T[]) {
  const byName = new Map<string, T>();
  for (const item of items) {
    const key = normalizeProductName(item.name ?? item.Name ?? "");
    if (!key) continue;
    const existing = byName.get(key);
    if (!existing || productPickScore(item) > productPickScore(existing)) {
      byName.set(key, item);
    }
  }
  return [...byName.values()];
}

export function displayRestockCode(p: ProductLike) {
  return p.barcode ?? p.Barcode ?? p.stockCode ?? p.StockCode ?? "—";
}
