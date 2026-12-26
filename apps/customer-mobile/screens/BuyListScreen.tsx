import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Card, EmptyState, PremiumInput, PrimaryButton, SecondaryButton, SectionTitle } from "../components/ui";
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
  inCartStoreName?: string;
  matchCount: number;
};

type BasketLine = {
  itemId: string;
  itemName: string;
  productId: string;
  productName: string;
  quantity: number;
  price: number;
  lineTotal: number;
};

type StoreBasket = {
  storeId: string;
  storeName: string;
  itemCount: number;
  openItemCount: number;
  total: number;
  missing: string[];
  lines: BasketLine[];
};

type ListState = { items: ListItem[]; baskets: StoreBasket[] };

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
    inCartStoreName: str(raw, "inCartStoreName", "InCartStoreName") || undefined,
    matchCount: num(raw, "matchCount", "MatchCount"),
  };
}

function readLine(raw: unknown): BasketLine | null {
  if (!raw || typeof raw !== "object") return null;
  const itemId = str(raw, "itemId", "ItemId");
  const productId = str(raw, "productId", "ProductId");
  if (!itemId || !productId) return null;
  return {
    itemId,
    itemName: str(raw, "itemName", "ItemName"),
    productId,
    productName: str(raw, "productName", "ProductName"),
    quantity: Math.max(1, num(raw, "quantity", "Quantity") || 1),
    price: num(raw, "price", "Price"),
    lineTotal: num(raw, "lineTotal", "LineTotal"),
  };
}

function readBasket(raw: unknown): StoreBasket | null {
  if (!raw || typeof raw !== "object") return null;
  const storeId = str(raw, "storeId", "StoreId");
  if (!storeId) return null;
  const missing = pick<unknown[]>(raw, "missing", "Missing") ?? [];
  const lines = pick<unknown[]>(raw, "lines", "Lines") ?? [];
  return {
    storeId,
    storeName: str(raw, "storeName", "StoreName"),
    itemCount: num(raw, "itemCount", "ItemCount"),
    openItemCount: num(raw, "openItemCount", "OpenItemCount"),
    total: num(raw, "total", "Total"),
    missing: missing.map(String),
    lines: lines.map(readLine).filter((line): line is BasketLine => Boolean(line)),
  };
}

function readList(body: unknown): ListState {
  const items = pick<unknown[]>(body, "items", "Items") ?? [];
  const baskets = pick<unknown[]>(body, "storeBaskets", "StoreBaskets") ?? [];
  return {
    items: items.map(readItem).filter((item): item is ListItem => Boolean(item)),
    baskets: baskets.map(readBasket).filter((basket): basket is StoreBasket => Boolean(basket)),
  };
}

async function readError(res: Response): Promise<string> {
  const body = await res.json().catch(() => ({}));
  return String((body as { message?: string; title?: string }).message
    ?? (body as { title?: string }).title
    ?? `Request failed (${res.status})`);
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

export function BuyListScreen({
  request: requestProp,
  onShop,
}: {
  request: RequestFn;
  onShop: (storeId: string, storeName: string) => Promise<void>;
}) {
  const requestRef = useRef(requestProp);
  requestRef.current = requestProp;
  const request = useCallback<RequestFn>((path, init) => requestRef.current(path, init), []);
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [items, setItems] = useState<ListItem[]>([]);
  const [baskets, setBaskets] = useState<StoreBasket[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [expandedItem, setExpandedItem] = useState<string | null>(null);
  const [expandedSuggestion, setExpandedSuggestion] = useState<string | null>(null);
  const [expandedBasket, setExpandedBasket] = useState<string | null>(null);
  const latestMutation = useRef(0);

  const applyList = useCallback((list: ListState) => {
    setItems(list.items);
    setBaskets(list.baskets);
  }, []);

  const loadList = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const res = await request("/api/customer/shopping-list");
      if (!res.ok) throw new Error(await readError(res));
      applyList(readList(await res.json()));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your shopping list.");
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [request, applyList]);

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

  /** Applies the change on screen first; the server reply replaces it unless a newer change is in flight. */
  async function mutate(path: string, init: RequestInit, optimistic?: (current: ListItem[]) => ListItem[]) {
    const id = ++latestMutation.current;
    setError(null);
    setNotice(null);
    if (optimistic) setItems(optimistic);
    else setBusy(true);
    try {
      const res = await request(path, init);
      if (!res.ok) throw new Error(await readError(res));
      const list = readList(await res.json());
      if (id === latestMutation.current) applyList(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update your shopping list.");
      if (optimistic) await loadList(true);
    } finally {
      if (!optimistic) setBusy(false);
    }
  }

  function updateItem(item: ListItem, patch: Partial<Pick<ListItem, "quantity" | "isChecked">>) {
    void mutate(
      `/api/customer/shopping-list/items/${item.id}`,
      { method: "PATCH", body: JSON.stringify(patch) },
      (current) => current.map((row) => (row.id === item.id ? { ...row, ...patch } : row))
    );
  }

  function removeItem(item: ListItem) {
    void mutate(
      `/api/customer/shopping-list/items/${item.id}`,
      { method: "DELETE" },
      (current) => current.filter((row) => row.id !== item.id)
    );
  }

  function chooseOffer(item: ListItem, offer: Offer) {
    setExpandedItem(null);
    void mutate(`/api/customer/shopping-list/items/${item.id}`, {
      method: "PATCH",
      body: JSON.stringify({ productId: offer.productId }),
    });
  }

  async function addSuggestion(offer: Offer) {
    setQuery("");
    setSuggestions([]);
    setExpandedSuggestion(null);
    await mutate("/api/customer/shopping-list/items", {
      method: "POST",
      body: JSON.stringify({ name: offer.name, productId: offer.productId, quantity: 1 }),
    });
  }

  async function addTyped() {
    const name = query.trim();
    if (!name || busy) return;
    setQuery("");
    setSuggestions([]);
    setExpandedSuggestion(null);
    await mutate("/api/customer/shopping-list/items", {
      method: "POST",
      body: JSON.stringify({ name, quantity: 1 }),
    });
  }

  const openItems = items.filter((item) => !item.isChecked);
  const checkedItems = items.filter((item) => item.isChecked);

  async function shop(basket: StoreBasket) {
    const { storeId, storeName } = basket;
    latestMutation.current += 1;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await request("/api/customer/shopping-list/shop", {
        method: "POST",
        body: JSON.stringify({
          storeId,
          lines: basket.lines.map((line) => ({ itemId: line.itemId, productId: line.productId })),
        }),
      });
      if (!res.ok) throw new Error(await readError(res));
      const body = await res.json();
      const added = pick<unknown[]>(body, "added", "Added") ?? [];
      const skipped = pick<unknown[]>(body, "skipped", "Skipped") ?? [];
      const list = pick<unknown>(body, "list", "List");
      if (list) applyList(readList(list));
      else await loadList(true);
      setExpandedBasket(null);
      if (added.length === 0) {
        setError(
          skipped.length
            ? `Nothing from this list could be added at ${storeName}. Stock may have just changed.`
            : "Add items to your list before shopping."
        );
        return;
      }
      if (skipped.length === 0) {
        await onShop(storeId, storeName);
        return;
      }
      setNotice(
        `Added ${plural(added.length, "item")} to your ${storeName} cart. ${plural(skipped.length, "item")} still to buy — pick another store below.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add this list to your cart.");
    } finally {
      setBusy(false);
    }
  }

  function renderOpenItem(item: ListItem) {
    const pickedOffer = item.productId && item.cheapest && item.productId !== item.cheapest.productId
      ? { storeName: item.storeName, price: item.price }
      : null;
    const offers = [item.cheapest, ...item.otherStores].filter((offer): offer is Offer => Boolean(offer));
    const expanded = expandedItem === item.id;
    const needsChoice = !item.productId && item.matchCount > 1;
    return (
      <Card key={item.id} style={styles.item}>
        <View style={styles.itemTop}>
          <Pressable
            onPress={() => updateItem(item, { isChecked: true })}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: false }}
            accessibilityLabel={`Check off ${item.name}`}
            hitSlop={8}
            style={styles.check}
          />
          <View style={styles.itemCopy}>
            <Text style={styles.itemName}>{item.name}</Text>
            {needsChoice ? (
              <Pressable onPress={() => setExpandedItem(expanded ? null : item.id)} accessibilityRole="button">
                <Text style={styles.choosePrompt}>
                  {item.matchCount} products match · Choose one so the right item is added
                </Text>
              </Pressable>
            ) : (
              <Text style={typography.caption}>
                {pickedOffer
                  ? `Your pick: ${pickedOffer.storeName ?? "Store"}${pickedOffer.price != null ? ` · ${formatAud(pickedOffer.price)}` : ""}`
                  : item.cheapest
                    ? `${item.cheapest.inStock ? "Cheapest" : "Out of stock"}: ${item.cheapest.storeName} · ${formatAud(item.cheapest.price)}`
                    : "No store sells this yet"}
              </Text>
            )}
          </View>
        </View>
        <View style={styles.qtyRow}>
          <Pressable
            onPress={() => updateItem(item, { quantity: item.quantity - 1 })}
            disabled={item.quantity <= 1}
            style={[styles.qtyBtn, item.quantity <= 1 && styles.qtyBtnDisabled]}
            accessibilityLabel={`Decrease ${item.name}`}
          >
            <Text style={styles.qtyBtnText}>−</Text>
          </Pressable>
          <Text style={styles.qty}>{item.quantity}</Text>
          <Pressable
            onPress={() => updateItem(item, { quantity: Math.min(99, item.quantity + 1) })}
            disabled={item.quantity >= 99}
            style={styles.qtyBtn}
            accessibilityLabel={`Increase ${item.name}`}
          >
            <Text style={styles.qtyBtnText}>+</Text>
          </Pressable>
          {offers.length > 1 ? (
            <Pressable
              onPress={() => setExpandedItem(expanded ? null : item.id)}
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              style={styles.compareBtn}
            >
              <Text style={styles.compareText}>
                {expanded ? "Hide" : needsChoice ? "Choose product" : `Compare ${plural(offers.length, "option")}`}
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => removeItem(item)}
            accessibilityLabel={`Remove ${item.name}`}
            hitSlop={8}
            style={styles.removeBtn}
          >
            <Ionicons name="trash-outline" size={18} color={colors.muted} />
          </Pressable>
        </View>
        {expanded ? (
          <View style={styles.offerList}>
            {offers.map((offer) => {
              const chosen = item.productId ? offer.productId === item.productId : !needsChoice && offer.productId === item.cheapest?.productId;
              return (
                <Pressable
                  key={offer.productId}
                  onPress={() => chooseOffer(item, offer)}
                  disabled={busy || chosen}
                  style={[styles.offerRow, chosen && styles.offerRowChosen]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: chosen }}
                >
                  <View style={styles.itemCopy}>
                    <Text style={styles.offerName} numberOfLines={1}>{offer.name}</Text>
                    <Text style={typography.caption}>
                      {offer.storeName}{offer.inStock ? "" : " · Out of stock"}
                    </Text>
                  </View>
                  <Text style={styles.offerPrice}>{formatAud(offer.price)}</Text>
                  {chosen ? <Ionicons name="checkmark-circle" size={18} color={colors.clearance} /> : null}
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </Card>
    );
  }

  function renderCheckedItem(item: ListItem) {
    return (
      <View key={item.id} style={styles.doneRow}>
        <Pressable
          onPress={() => updateItem(item, { isChecked: false })}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: true }}
          accessibilityLabel={`Uncheck ${item.name}`}
          hitSlop={8}
          style={[styles.check, styles.checkOn]}
        >
          <Ionicons name="checkmark" size={16} color="#fff" />
        </Pressable>
        <View style={styles.itemCopy}>
          <Text style={[styles.doneName, styles.checkedName]} numberOfLines={1}>
            {item.name}
            {item.quantity > 1 ? ` × ${item.quantity}` : ""}
          </Text>
          {item.inCartStoreName ? (
            <Text style={styles.inCart} numberOfLines={1}>In your {item.inCartStoreName} cart</Text>
          ) : null}
        </View>
        <Pressable onPress={() => removeItem(item)} accessibilityLabel={`Remove ${item.name}`} hitSlop={8}>
          <Ionicons name="close" size={18} color={colors.muted} />
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <PremiumInput
        value={query}
        onChangeText={setQuery}
        placeholder="Add an item: atta, milk, rice..."
        autoCorrect={false}
        returnKeyType="done"
        blurOnSubmit={false}
        onSubmitEditing={() => void addTyped()}
        accessibilityLabel="Add a product to your shopping list"
      />
      {query.trim() ? (
        <Pressable onPress={() => void addTyped()} disabled={busy} style={styles.addTyped}>
          <Ionicons name="add-circle-outline" size={18} color={colors.primaryMuted} />
          <Text style={styles.addTypedText}>Add “{query.trim()}”</Text>
        </Pressable>
      ) : null}
      {suggestions.map((suggestion) => {
        const key = `${suggestion.best.productId}-${suggestion.name}`;
        const expanded = expandedSuggestion === key;
        return (
          <Card key={key} style={styles.suggestion}>
            <View style={styles.suggestionTop}>
              <Pressable onPress={() => void addSuggestion(suggestion.best)} disabled={busy} style={styles.itemCopy}>
                <Text style={styles.itemName}>{suggestion.name}</Text>
                <Text style={typography.caption}>
                  {suggestion.best.inStock ? "" : "Out of stock · "}
                  {suggestion.best.storeName} · {formatAud(suggestion.best.price)}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void addSuggestion(suggestion.best)}
                disabled={busy}
                accessibilityLabel={`Add ${suggestion.name} to your list`}
                hitSlop={8}
              >
                <Ionicons name="add-circle" size={28} color={colors.primary} />
              </Pressable>
            </View>
            {suggestion.otherStores.length ? (
              <Pressable onPress={() => setExpandedSuggestion(expanded ? null : key)} accessibilityRole="button">
                <Text style={styles.compareText}>
                  {expanded ? "Hide other stores" : `Also at ${plural(suggestion.otherStores.length, "other store")}`}
                </Text>
              </Pressable>
            ) : null}
            {expanded
              ? suggestion.otherStores.map((offer) => (
                  <Pressable
                    key={offer.productId}
                    onPress={() => void addSuggestion(offer)}
                    disabled={busy}
                    style={styles.offerRow}
                  >
                    <Text style={[typography.caption, styles.itemCopy]}>
                      {offer.storeName}{offer.inStock ? "" : " · Out of stock"}
                    </Text>
                    <Text style={styles.offerPrice}>{formatAud(offer.price)}</Text>
                  </Pressable>
                ))
              : null}
          </Card>
        );
      })}

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      {loading ? <Text style={typography.body}>Loading your list…</Text> : null}
      {!loading && items.length === 0 ? (
        <EmptyState title="Your list is empty" message="Add products you want to buy. The list stays saved for next time." />
      ) : null}

      {openItems.length > 0 ? <SectionTitle>{`To buy (${openItems.length})`}</SectionTitle> : null}
      {openItems.map(renderOpenItem)}

      {openItems.length > 0 ? (
        <View style={styles.shopBlock}>
          <SectionTitle>Shop this list</SectionTitle>
          {baskets.length === 0 ? (
            <Text style={typography.caption}>No store has these items in stock yet.</Text>
          ) : (
            <Text style={typography.caption}>Tap a store to see exactly what goes in your cart.</Text>
          )}
          {baskets.map((basket, index) => {
            const complete = basket.itemCount >= basket.openItemCount;
            const expanded = expandedBasket === basket.storeId;
            return (
              <View key={basket.storeId} style={[styles.basket, index === 0 && styles.basketBest]}>
                <Pressable
                  onPress={() => setExpandedBasket(expanded ? null : basket.storeId)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  accessibilityLabel={`${basket.storeName}, ${basket.itemCount} of ${basket.openItemCount} items, ${formatAud(basket.total)}`}
                  style={({ pressed }) => [styles.basketHeader, pressed && styles.basketPressed]}
                >
                  <View style={styles.itemCopy}>
                    <View style={styles.basketTitleRow}>
                      <Text style={styles.basketName} numberOfLines={1}>{basket.storeName}</Text>
                      {index === 0 ? <Text style={styles.bestBadge}>Best pick</Text> : null}
                    </View>
                    <Text style={typography.caption}>
                      {complete
                        ? `All ${plural(basket.openItemCount, "item")}`
                        : `${basket.itemCount} of ${plural(basket.openItemCount, "item")}`}
                    </Text>
                    {!complete && basket.missing.length && !expanded ? (
                      <Text style={styles.missing} numberOfLines={1}>
                        Missing: {basket.missing.join(", ")}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={styles.basketTotal}>{formatAud(basket.total)}</Text>
                  <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={18} color={colors.muted} />
                </Pressable>
                {expanded ? (
                  <View style={styles.preview}>
                    {basket.lines.map((line) => (
                      <View key={line.itemId} style={styles.previewRow}>
                        <View style={styles.itemCopy}>
                          <Text style={styles.offerName} numberOfLines={2}>{line.productName}</Text>
                          {line.itemName.toLowerCase() !== line.productName.toLowerCase() ? (
                            <Text style={typography.caption} numberOfLines={1}>For “{line.itemName}”</Text>
                          ) : null}
                        </View>
                        <Text style={styles.previewQty}>
                          {line.quantity} × {formatAud(line.price)}
                        </Text>
                        <Text style={styles.offerPrice}>{formatAud(line.lineTotal)}</Text>
                      </View>
                    ))}
                    {basket.missing.length ? (
                      <Text style={styles.missing}>Not at this store: {basket.missing.join(", ")}</Text>
                    ) : null}
                    <PrimaryButton
                      label={`Add ${plural(basket.itemCount, "item")} to cart · ${formatAud(basket.total)}`}
                      disabled={busy}
                      onPress={() => void shop(basket)}
                    />
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {checkedItems.length > 0 ? (
        <View style={styles.doneBlock}>
          <SectionTitle>{`Done (${checkedItems.length})`}</SectionTitle>
          <Card style={styles.doneCard}>{checkedItems.map(renderCheckedItem)}</Card>
          <View style={styles.doneActions}>
            <SecondaryButton
              compact
              label="Uncheck all"
              disabled={busy}
              onPress={() => void mutate("/api/customer/shopping-list/uncheck-all", { method: "POST", body: "{}" })}
            />
            <SecondaryButton
              compact
              label="Clear done"
              disabled={busy}
              onPress={() => void mutate("/api/customer/shopping-list/clear-checked", { method: "POST", body: "{}" })}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  addTyped: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 4 },
  addTypedText: { color: colors.primaryMuted, fontWeight: "600", fontSize: 14 },
  suggestion: { gap: 6 },
  suggestionTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  item: { gap: 10 },
  itemTop: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  itemCopy: { flex: 1, gap: 2 },
  itemName: { color: colors.text, fontSize: 16, fontWeight: "700" },
  checkedName: { textDecorationLine: "line-through", color: colors.muted },
  check: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  checkOn: { backgroundColor: colors.clearance, borderColor: colors.clearance, marginTop: 0 },
  qtyRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 34 },
  qtyBtn: {
    width: 32,
    height: 32,
    borderRadius: radii.pill,
    backgroundColor: colors.bgMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  qtyBtnDisabled: { opacity: 0.4 },
  qtyBtnText: { fontSize: 18, fontWeight: "700", color: colors.text },
  qty: { minWidth: 20, textAlign: "center", fontWeight: "700", color: colors.text },
  compareBtn: { marginLeft: 4 },
  compareText: { color: colors.clearance, fontSize: 13, fontWeight: "600" },
  removeBtn: { marginLeft: "auto", padding: 4 },
  offerList: { gap: 6, paddingLeft: 34 },
  offerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: radii.md,
    backgroundColor: colors.bgInput,
  },
  offerRowChosen: { backgroundColor: colors.clearanceDim },
  offerName: { color: colors.text, fontSize: 14, fontWeight: "600" },
  offerPrice: { color: colors.text, fontWeight: "700" },
  shopBlock: { gap: 8, marginTop: spacing.sm },
  basket: {
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgSurface,
    overflow: "hidden",
  },
  basketHeader: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14 },
  basketBest: { borderColor: colors.primary, backgroundColor: colors.primaryDim },
  basketPressed: { opacity: 0.85 },
  preview: {
    gap: 10,
    paddingHorizontal: 14,
    paddingBottom: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.bgSurface,
  },
  previewRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  previewQty: { color: colors.muted, fontSize: 13 },
  choosePrompt: { color: colors.warning, fontSize: 13, fontWeight: "600" },
  inCart: { color: colors.clearance, fontSize: 12, fontWeight: "600" },
  basketTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  basketName: { color: colors.text, fontSize: 16, fontWeight: "700", flexShrink: 1 },
  bestBadge: {
    color: colors.onPrimary,
    backgroundColor: colors.primary,
    fontSize: 11,
    fontWeight: "700",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
    overflow: "hidden",
  },
  basketTotal: { color: colors.text, fontSize: 17, fontWeight: "800" },
  missing: { color: colors.warning, fontSize: 12 },
  doneBlock: { gap: 8, marginTop: spacing.sm },
  doneCard: { gap: 12 },
  doneRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  doneName: { fontSize: 15 },
  doneActions: { flexDirection: "row", gap: 8 },
  error: { color: colors.deal, fontSize: 13 },
  notice: { color: colors.clearance, fontSize: 13 },
});
