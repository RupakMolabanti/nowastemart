import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  Card,
  EmptyState,
  PremiumInput,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
} from "../components/ui";
import { formatAud } from "../lib/currency";
import { num, pick, str } from "../lib/normalize";
import { colors, radii, spacing, typography } from "../theme";

type RequestFn = (path: string, init?: RequestInit) => Promise<Response>;

type Offer = {
  productId: string;
  name: string;
  storeId: string;
  storeName: string;
  price: number;
  availableQuantity: number;
  inStock: boolean;
};

type Suggestion = {
  name: string;
  best: Offer;
  otherStores: Offer[];
};

type ListItem = {
  id: string;
  name: string;
  quantity: number;
  isChecked: boolean;
  productId?: string;
  storeId?: string;
  storeName?: string;
  price?: number;
  inStock: boolean;
  cheapest?: Offer;
  otherStores: Offer[];
};

function readOffer(raw: unknown): Offer | null {
  if (!raw || typeof raw !== "object") return null;
  const productId = str(raw, "productId", "ProductId");
  if (!productId) return null;
  return {
    productId,
    name: str(raw, "name", "Name"),
    storeId: str(raw, "storeId", "StoreId"),
    storeName: str(raw, "storeName", "StoreName"),
    price: num(raw, "price", "Price"),
    availableQuantity: num(raw, "availableQuantity", "AvailableQuantity"),
    inStock: Boolean(pick(raw, "inStock", "InStock")),
  };
}

function readItem(raw: unknown): ListItem | null {
  if (!raw || typeof raw !== "object") return null;
  const id = str(raw, "id", "Id");
  if (!id) return null;
  const others = pick<unknown[]>(raw, "otherStores", "OtherStores") ?? [];
  return {
    id,
    name: str(raw, "name", "Name"),
    quantity: Math.max(1, num(raw, "quantity", "Quantity") || 1),
    isChecked: Boolean(pick(raw, "isChecked", "IsChecked")),
    productId: str(raw, "productId", "ProductId") || undefined,
    storeId: str(raw, "storeId", "StoreId") || undefined,
    storeName: str(raw, "storeName", "StoreName") || undefined,
    price: pick(raw, "price", "Price") == null ? undefined : num(raw, "price", "Price"),
    inStock: Boolean(pick(raw, "inStock", "InStock")),
    cheapest: readOffer(pick(raw, "cheapest", "Cheapest")) ?? undefined,
    otherStores: others.map(readOffer).filter((offer): offer is Offer => Boolean(offer)),
  };
}

function readList(body: unknown): ListItem[] {
  const items = pick<unknown[]>(body, "items", "Items") ?? [];
  return items.map(readItem).filter((item): item is ListItem => Boolean(item));
}

async function readError(res: Response): Promise<string> {
  const body = await res.json().catch(() => ({}));
  return String((body as { message?: string; title?: string }).message
    ?? (body as { title?: string }).title
    ?? `Request failed (${res.status})`);
}

export function BuyListScreen({
  request,
  onShop,
}: {
  request: RequestFn;
  onShop: (storeId: string, storeName: string) => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [items, setItems] = useState<ListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [shopStoreId, setShopStoreId] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await request("/api/customer/shopping-list");
      if (!res.ok) throw new Error(await readError(res));
      setItems(readList(await res.json()));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your shopping list.");
    } finally {
      setLoading(false);
    }
  }, [request]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 1) {
      setSuggestions([]);
      return;
    }
    const handle = setTimeout(() => {
      void (async () => {
        try {
          const res = await request(`/api/customer/shopping-list/suggest?q=${encodeURIComponent(term)}`);
          if (!res.ok) return;
          const body = await res.json();
          const rows = Array.isArray(body) ? body : [];
          setSuggestions(
            rows
              .map((row) => {
                const best = readOffer(pick(row, "best", "Best"));
                if (!best) return null;
                const others = pick<unknown[]>(row, "otherStores", "OtherStores") ?? [];
                return {
                  name: str(row, "name", "Name") || best.name,
                  best,
                  otherStores: others.map(readOffer).filter((offer): offer is Offer => Boolean(offer)),
                };
              })
              .filter((row): row is Suggestion => Boolean(row))
          );
        } catch {
          setSuggestions([]);
        }
      })();
    }, 250);
    return () => clearTimeout(handle);
  }, [query, request]);

  async function mutate(path: string, init: RequestInit) {
    setBusy(true);
    setError(null);
    try {
      const res = await request(path, init);
      if (!res.ok) throw new Error(await readError(res));
      setItems(readList(await res.json()));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update your shopping list.");
    } finally {
      setBusy(false);
    }
  }

  async function addSuggestion(offer: Offer) {
    await mutate("/api/customer/shopping-list/items", {
      method: "POST",
      body: JSON.stringify({ name: offer.name, productId: offer.productId, quantity: 1 }),
    });
    setQuery("");
    setSuggestions([]);
  }

  async function addTyped() {
    const name = query.trim();
    if (!name) return;
    await mutate("/api/customer/shopping-list/items", {
      method: "POST",
      body: JSON.stringify({ name, quantity: 1 }),
    });
    setQuery("");
    setSuggestions([]);
  }

  const storeChoices = useMemo(() => {
    const map = new Map<string, { storeId: string; storeName: string; count: number }>();
    for (const item of items) {
      if (item.isChecked) continue;
      const offers = [item.cheapest, ...item.otherStores].filter((offer): offer is Offer => Boolean(offer?.inStock));
      const seen = new Set<string>();
      for (const offer of offers) {
        if (seen.has(offer.storeId)) continue;
        seen.add(offer.storeId);
        const current = map.get(offer.storeId);
        map.set(offer.storeId, {
          storeId: offer.storeId,
          storeName: offer.storeName,
          count: (current?.count ?? 0) + 1,
        });
      }
    }
    return [...map.values()].sort((a, b) => b.count - a.count || a.storeName.localeCompare(b.storeName));
  }, [items]);

  const openCount = items.filter((item) => !item.isChecked).length;
  const checkedCount = items.length - openCount;

  async function shop(storeId: string, storeName: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await request("/api/customer/shopping-list/shop", {
        method: "POST",
        body: JSON.stringify({ storeId }),
      });
      if (!res.ok) throw new Error(await readError(res));
      const body = await res.json();
      const added = pick<unknown[]>(body, "added", "Added") ?? [];
      const skipped = pick<unknown[]>(body, "skipped", "Skipped") ?? [];
      if (added.length === 0) {
        setError(
          skipped.length
            ? `Nothing from this list is available at ${storeName}.`
            : "Add items to your list before shopping."
        );
        return;
      }
      const skippedNote = skipped.length ? ` ${skipped.length} item${skipped.length === 1 ? "" : "s"} not available there.` : "";
      setNotice(`Added ${added.length} item${added.length === 1 ? "" : "s"} from ${storeName} to your cart.${skippedNote}`);
      setShopStoreId(null);
      if (skipped.length === 0) await onShop(storeId, storeName);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add this list to your cart.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.wrap}>
      <Text style={typography.body}>
        Type a product name. Suggestions come from stores, with the cheapest in-stock price.
      </Text>
      <PremiumInput
        value={query}
        onChangeText={setQuery}
        placeholder="atta, milk, rice..."
        autoCorrect={false}
        accessibilityLabel="Add a product to your shopping list"
      />
      {query.trim() ? (
        <Pressable onPress={() => void addTyped()} disabled={busy} style={styles.addTyped}>
          <Text style={styles.addTypedText}>Add “{query.trim()}” without picking a brand</Text>
        </Pressable>
      ) : null}
      {suggestions.map((suggestion) => (
        <Card key={`${suggestion.best.productId}-${suggestion.name}`} style={styles.suggestion}>
          <Pressable onPress={() => void addSuggestion(suggestion.best)} disabled={busy}>
            <Text style={styles.itemName}>{suggestion.name}</Text>
            <Text style={typography.caption}>
              {suggestion.best.inStock ? "In stock" : "Out of stock"} · {suggestion.best.storeName} · {formatAud(suggestion.best.price)}
              {suggestion.otherStores.length
                ? ` · ${suggestion.otherStores.length} other store${suggestion.otherStores.length === 1 ? "" : "s"}`
                : ""}
            </Text>
          </Pressable>
          {suggestion.otherStores.map((offer) => (
            <Pressable key={offer.productId} onPress={() => void addSuggestion(offer)} disabled={busy} style={styles.altRow}>
              <Text style={typography.caption}>
                {offer.storeName} · {formatAud(offer.price)} · {offer.inStock ? "In stock" : "Out of stock"}
              </Text>
            </Pressable>
          ))}
        </Card>
      ))}

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      <SectionTitle>Your list</SectionTitle>
      {loading ? <Text style={typography.body}>Loading your list…</Text> : null}
      {!loading && items.length === 0 ? (
        <EmptyState title="Your list is empty" message="Add products you want to buy. The list stays saved for next time." />
      ) : null}

      {items.map((item) => (
        <Card key={item.id} style={styles.item}>
          <View style={styles.itemTop}>
            <Pressable
              onPress={() =>
                void mutate(`/api/customer/shopping-list/items/${item.id}`, {
                  method: "PATCH",
                  body: JSON.stringify({ isChecked: !item.isChecked }),
                })
              }
              accessibilityRole="checkbox"
              accessibilityState={{ checked: item.isChecked }}
              accessibilityLabel={item.isChecked ? `Uncheck ${item.name}` : `Check off ${item.name}`}
              style={[styles.check, item.isChecked && styles.checkOn]}
            >
              {item.isChecked ? <Ionicons name="checkmark" size={16} color="#fff" /> : null}
            </Pressable>
            <View style={styles.itemCopy}>
              <Text style={[styles.itemName, item.isChecked && styles.checkedName]}>{item.name}</Text>
              <Text style={typography.caption}>
                {item.cheapest
                  ? `${item.cheapest.inStock ? "Cheapest in stock" : "Best match"}: ${item.cheapest.storeName} · ${formatAud(item.cheapest.price)}`
                  : "No store match yet"}
              </Text>
              {item.storeName && item.productId && item.cheapest && item.productId !== item.cheapest.productId ? (
                <Text style={typography.caption}>
                  Chosen: {item.storeName}
                  {item.price != null ? ` · ${formatAud(item.price)}` : ""}
                </Text>
              ) : null}
              {item.otherStores.slice(0, 3).map((offer) => (
                <Pressable
                  key={offer.productId}
                  onPress={() =>
                    void mutate(`/api/customer/shopping-list/items/${item.id}`, {
                      method: "PATCH",
                      body: JSON.stringify({ productId: offer.productId }),
                    })
                  }
                >
                  <Text style={styles.altLink}>
                    {offer.storeName} · {formatAud(offer.price)} · {offer.inStock ? "In stock" : "Out of stock"}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={styles.qtyRow}>
            <Pressable
              onPress={() =>
                void mutate(`/api/customer/shopping-list/items/${item.id}`, {
                  method: "PATCH",
                  body: JSON.stringify({ quantity: Math.max(1, item.quantity - 1) }),
                })
              }
              disabled={busy || item.quantity <= 1}
              style={styles.qtyBtn}
              accessibilityLabel={`Decrease ${item.name}`}
            >
              <Text style={styles.qtyBtnText}>−</Text>
            </Pressable>
            <Text style={styles.qty}>{item.quantity}</Text>
            <Pressable
              onPress={() =>
                void mutate(`/api/customer/shopping-list/items/${item.id}`, {
                  method: "PATCH",
                  body: JSON.stringify({ quantity: item.quantity + 1 }),
                })
              }
              disabled={busy}
              style={styles.qtyBtn}
              accessibilityLabel={`Increase ${item.name}`}
            >
              <Text style={styles.qtyBtnText}>+</Text>
            </Pressable>
            <Pressable
              onPress={() =>
                void mutate(`/api/customer/shopping-list/items/${item.id}`, { method: "DELETE" })
              }
              disabled={busy}
              accessibilityLabel={`Remove ${item.name}`}
            >
              <Text style={styles.remove}>Remove</Text>
            </Pressable>
          </View>
        </Card>
      ))}

      {openCount > 0 ? (
        <View style={styles.shopBlock}>
          <PrimaryButton
            label="Shop this list"
            disabled={busy || storeChoices.length === 0}
            onPress={() => {
              if (storeChoices.length === 1) {
                void shop(storeChoices[0].storeId, storeChoices[0].storeName);
                return;
              }
              setShopStoreId(shopStoreId ? null : storeChoices[0]?.storeId ?? null);
            }}
          />
          {storeChoices.length === 0 ? (
            <Text style={typography.caption}>No unchecked item is in stock at a store yet.</Text>
          ) : null}
          {shopStoreId && storeChoices.length > 1
            ? storeChoices.map((store) => (
                <SecondaryButton
                  key={store.storeId}
                  label={`${store.storeName} · ${store.count} item${store.count === 1 ? "" : "s"}`}
                  onPress={() => void shop(store.storeId, store.storeName)}
                />
              ))
            : null}
        </View>
      ) : null}

      {checkedCount > 0 ? (
        <View style={styles.shopBlock}>
          <SecondaryButton
            label="Uncheck all"
            onPress={() => void mutate("/api/customer/shopping-list/uncheck-all", { method: "POST", body: "{}" })}
          />
          <SecondaryButton
            label="Clear checked items"
            onPress={() => void mutate("/api/customer/shopping-list/clear-checked", { method: "POST", body: "{}" })}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  addTyped: { paddingVertical: 4 },
  addTypedText: { color: colors.primaryMuted, fontWeight: "600", fontSize: 13 },
  suggestion: { gap: 6 },
  altRow: { paddingTop: 4 },
  item: { gap: 10 },
  itemTop: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  itemCopy: { flex: 1, gap: 2 },
  itemName: { color: colors.text, fontSize: 16, fontWeight: "700" },
  checkedName: { textDecorationLine: "line-through", color: colors.muted },
  check: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  checkOn: { backgroundColor: colors.clearance, borderColor: colors.clearance },
  altLink: { color: colors.clearance, fontSize: 12, fontWeight: "600" },
  qtyRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  qtyBtn: {
    width: 32,
    height: 32,
    borderRadius: radii.pill,
    backgroundColor: colors.bgMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  qtyBtnText: { fontSize: 18, fontWeight: "700", color: colors.text },
  qty: { minWidth: 20, textAlign: "center", fontWeight: "700", color: colors.text },
  remove: { marginLeft: "auto", color: colors.deal, fontWeight: "600" },
  shopBlock: { gap: 8, marginTop: 4 },
  error: { color: colors.deal, fontSize: 13 },
  notice: { color: colors.clearance, fontSize: 13 },
});
