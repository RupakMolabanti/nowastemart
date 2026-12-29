import React, { useEffect, useMemo, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import {
  applyProductFilters,
  categoryFiltersAreActive,
  DEFAULT_PRODUCT_FILTERS,
  sortIsActive,
  type ProductFilterState,
  type ProductSortBy,
  type FilterableOffer,
} from "../lib/productFilters";
import { ALL_CATEGORY_PARENTS } from "../lib/categoryIcons";
import { colors, radii, spacing } from "../theme";

const SORT_OPTIONS: { key: ProductSortBy; label: string }[] = [
  { key: "featured", label: "Featured" },
  { key: "priceAsc", label: "Price low-high" },
  { key: "priceDesc", label: "Price high-low" },
  { key: "nameAsc", label: "Name A-Z" },
  { key: "discountDesc", label: "Best deal" },
];

const MAX_CHIP_ROWS = 3;

type OpenPanel = "filters" | "sort" | null;

type ChipItem = {
  key: string;
  label: string;
  selected: boolean;
  onPress: () => void;
};

type ProductFiltersProps<T extends FilterableOffer> = {
  offers: T[];
  /** Canonical parent departments. Defaults to full taxonomy. */
  categories?: string[];
  value?: ProductFilterState;
  onChange?: (next: ProductFilterState) => void;
  loading?: boolean;
  /** When already inside a category browse, hide the redundant category chips. */
  hideCategoryFilter?: boolean;
  /** Department already loaded from the server, so its chip stays highlighted. */
  activeCategory?: string | null;
  /** Leave the department browse when All is chosen. */
  onClearCategory?: () => void;
  /** Reload the list for every selected department. */
  onCategoriesChange?: (categories: string[]) => void;
  children: (filtered: T[]) => React.ReactNode;
};

function rowIndexFor(y: number, rows: number[]) {
  const index = rows.findIndex((rowY) => Math.abs(rowY - y) < 8);
  return index < 0 ? rows.length : index;
}

function Chip({ item }: { item: ChipItem }) {
  return (
    <Pressable
      onPress={item.onPress}
      style={[styles.chip, item.selected && styles.chipActive]}
      accessibilityRole="button"
      accessibilityState={{ selected: item.selected }}
      accessibilityLabel={item.label}
    >
      <Text style={[styles.chipText, item.selected && styles.chipTextActive]}>{item.label}</Text>
    </Pressable>
  );
}

function WrappingChips({ items, sheetTitle }: { items: ChipItem[]; sheetTitle: string }) {
  const [layoutY, setLayoutY] = useState<Record<string, number>>({});
  const [collapsed, setCollapsed] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const itemKey = items.map((item) => item.key).join("|");
  const [measuredKey, setMeasuredKey] = useState(itemKey);

  // Reset before paint so the new chip order can be measured again.
  // An effect would wipe layout that already arrived from onLayout.
  if (itemKey !== measuredKey) {
    setMeasuredKey(itemKey);
    setLayoutY({});
    setCollapsed(false);
  }

  const rows = useMemo(() => {
    const ys = Object.values(layoutY).sort((a, b) => a - b);
    const unique: number[] = [];
    for (const y of ys) {
      if (!unique.some((rowY) => Math.abs(rowY - y) < 8)) unique.push(y);
    }
    return unique;
  }, [layoutY]);

  const measured = items.length > 0 && items.every((item) => layoutY[item.key] != null);
  const overflow = measured && rows.length > MAX_CHIP_ROWS;

  useEffect(() => {
    if (overflow) setCollapsed(true);
  }, [overflow]);

  const visibleItems = collapsed
    ? items.filter((item) => rowIndexFor(layoutY[item.key] ?? 0, rows) < MAX_CHIP_ROWS)
    : items;
  const hiddenCount = Math.max(0, items.length - visibleItems.length);

  return (
    <View>
      <View style={[styles.chipWrap, !collapsed && !measured ? styles.chipMeasure : null]}>
        {(collapsed ? visibleItems : items).map((item) => (
          <View
            key={`${itemKey}:${item.key}`}
            onLayout={(event) => {
              if (collapsed) return;
              const y = Math.round(event.nativeEvent.layout.y);
              setLayoutY((prev) => (prev[item.key] === y ? prev : { ...prev, [item.key]: y }));
            }}
          >
            <Chip item={item} />
          </View>
        ))}
      </View>
      {collapsed && hiddenCount > 0 ? (
        <Pressable
          onPress={() => setSheetOpen(true)}
          style={styles.showMoreBtn}
          accessibilityRole="button"
          accessibilityLabel={`Show more ${sheetTitle}`}
        >
          <Text style={styles.showMoreText}>Show more ({hiddenCount})</Text>
        </Pressable>
      ) : null}

      <Modal visible={sheetOpen} transparent animationType="fade" onRequestClose={() => setSheetOpen(false)}>
        <View style={styles.sheetBackdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{sheetTitle}</Text>
            <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.sheetBody}>
              <View style={styles.chipWrap}>
                {items.map((item) => (
                  <Chip key={item.key} item={item} />
                ))}
              </View>
            </ScrollView>
            <Pressable
              onPress={() => setSheetOpen(false)}
              style={styles.doneBtn}
              accessibilityRole="button"
              accessibilityLabel="Done"
            >
              <Text style={styles.doneText}>Done</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

export function ProductFilters<T extends FilterableOffer>({
  offers,
  categories: categoriesProp,
  value,
  onChange,
  hideCategoryFilter,
  activeCategory,
  onClearCategory,
  onCategoriesChange,
  children,
}: ProductFiltersProps<T>) {
  const [openPanel, setOpenPanel] = useState<OpenPanel>(null);
  const [internal, setInternal] = useState<ProductFilterState>(DEFAULT_PRODUCT_FILTERS);
  /** Null until the shopper changes categories, so a server browse stays selected. */
  const [categorySelection, setCategorySelection] = useState<string[] | null>(null);
  const filters = value ?? internal;
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  const setFilters = (next: ProductFilterState) => {
    filtersRef.current = next;
    if (onChange) onChange(next);
    else setInternal(next);
  };

  // Always use the same parent departments as Shop by category (not random leaf names from the page).
  const categories = categoriesProp?.length ? categoriesProp : ALL_CATEGORY_PARENTS;
  const browseCategory = activeCategory?.trim() || null;
  const selectedCategories = categorySelection ?? (browseCategory ? [browseCategory] : filters.categories);

  const effectiveFilters = useMemo(() => {
    const localCategories = hideCategoryFilter ? [] : categorySelection ?? [];
    return { ...filters, categories: localCategories };
  }, [filters, hideCategoryFilter, categorySelection]);

  const filtered = useMemo(
    () => applyProductFilters(offers, effectiveFilters),
    [offers, effectiveFilters]
  );
  const categoryActive = categoryFiltersAreActive({ ...filters, categories: categorySelection ?? [] });
  const sortActive = sortIsActive(filters);
  const anyActive = categoryActive || sortActive;
  const sortLabel = SORT_OPTIONS.find((option) => option.key === filters.sortBy)?.label ?? "Sort by";
  const filterLabel = !categoryActive
    ? "Filters"
    : selectedCategories.length > 0
      ? `Filters · ${selectedCategories.length}`
      : "Filters on";

  function commitCategories(next: string[]) {
    setCategorySelection(next);
    setFilters({ ...filtersRef.current, categories: next });
    onCategoriesChange?.(next);
  }

  function toggleCategory(category: string) {
    const on = selectedCategories.includes(category);
    const next = on
      ? selectedCategories.filter((item) => item !== category)
      : [...selectedCategories, category];
    commitCategories(next);
  }

  function clearAll() {
    setCategorySelection(null);
    setFilters({ ...DEFAULT_PRODUCT_FILTERS });
    onCategoriesChange?.([]);
  }

  const categoryChips = useMemo(() => {
    const allChip: ChipItem = {
      key: "all",
      label: "All",
      selected: selectedCategories.length === 0,
      onPress: () => {
        if (browseCategory && onClearCategory) {
          onClearCategory();
          return;
        }
        commitCategories([]);
      },
    };
    const selected = categories
      .filter((category) => selectedCategories.includes(category))
      .map((category) => ({
        key: category,
        label: category,
        selected: true,
        onPress: () => toggleCategory(category),
      }));
    const rest = categories
      .filter((category) => !selectedCategories.includes(category))
      .map((category) => ({
        key: category,
        label: category,
        selected: false,
        onPress: () => toggleCategory(category),
      }));
    return [allChip, ...selected, ...rest];
    // Chip presses close over the latest selection through this render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [browseCategory, categories, onClearCategory, selectedCategories]);

  const sortChips: ChipItem[] = SORT_OPTIONS.map((opt) => ({
    key: opt.key,
    label: opt.label,
    selected: filters.sortBy === opt.key,
    onPress: () => setFilters({ ...filtersRef.current, sortBy: opt.key }),
  }));

  return (
    <View style={styles.wrap}>
      <View style={styles.toolbar}>
        <Pressable
          onPress={() => setOpenPanel((panel) => (panel === "filters" ? null : "filters"))}
          style={[styles.filterBtn, (openPanel === "filters" || categoryActive) && styles.filterBtnActive]}
          accessibilityRole="button"
          accessibilityLabel={filterLabel}
        >
          <Text style={[styles.filterBtnText, (openPanel === "filters" || categoryActive) && styles.filterBtnTextActive]}>
            {filterLabel}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setOpenPanel((panel) => (panel === "sort" ? null : "sort"))}
          style={[styles.filterBtn, (openPanel === "sort" || sortActive) && styles.filterBtnActive]}
          accessibilityRole="button"
          accessibilityLabel={sortActive ? `Sort by ${sortLabel}` : "Sort by"}
        >
          <Text style={[styles.filterBtnText, (openPanel === "sort" || sortActive) && styles.filterBtnTextActive]}>
            {sortActive ? sortLabel : "Sort by"}
          </Text>
        </Pressable>
        {anyActive ? (
          <Pressable onPress={clearAll} style={styles.clearBtn} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear filters">
            <Text style={styles.clearText}>Clear</Text>
          </Pressable>
        ) : null}
      </View>

      {openPanel === "sort" ? (
        <View style={styles.panel}>
          <Text style={styles.sectionLabel}>Sort by</Text>
          <WrappingChips items={sortChips} sheetTitle="Sort by" />
        </View>
      ) : null}

      {openPanel === "filters" ? (
        <View style={styles.panel}>
          {!hideCategoryFilter ? (
            <>
              <Text style={styles.sectionLabel}>Category</Text>
              <Text style={styles.hint}>Select one or more categories.</Text>
              <WrappingChips items={categoryChips} sheetTitle="Categories" />
            </>
          ) : null}

          <Text style={styles.sectionLabel}>Price range (A$)</Text>
          <View style={styles.priceRow}>
            <TextInput
              value={filters.minPrice}
              onChangeText={(minPrice) => setFilters({ ...filters, minPrice })}
              placeholder="Min"
              placeholderTextColor={colors.muted}
              keyboardType="decimal-pad"
              style={styles.priceInput}
            />
            <Text style={styles.priceSep}>-</Text>
            <TextInput
              value={filters.maxPrice}
              onChangeText={(maxPrice) => setFilters({ ...filters, maxPrice })}
              placeholder="Max"
              placeholderTextColor={colors.muted}
              keyboardType="decimal-pad"
              style={styles.priceInput}
            />
          </View>
        </View>
      ) : null}

      {children(filtered)}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm, zIndex: 2 },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  filterBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.bgMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterBtnActive: {
    backgroundColor: colors.primaryDim,
    borderColor: colors.borderAccent,
  },
  filterBtnText: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: "700",
  },
  filterBtnTextActive: {
    color: colors.primaryMuted,
  },
  clearBtn: { paddingVertical: 6, paddingHorizontal: 4 },
  clearText: { color: colors.primary, fontSize: 13, fontWeight: "700" },
  panel: {
    gap: 8,
    padding: 12,
    borderRadius: radii.md,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.borderAccent,
    zIndex: 3,
    width: "100%",
  },
  sectionLabel: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "700",
    marginTop: 4,
  },
  hint: {
    color: colors.muted,
    fontSize: 12,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingVertical: 2,
  },
  chipMeasure: {
    maxHeight: 124,
    overflow: "hidden",
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.primaryDim,
    borderColor: colors.borderAccent,
  },
  chipText: { color: colors.muted, fontSize: 12, fontWeight: "600" },
  chipTextActive: { color: colors.primaryMuted },
  showMoreBtn: {
    alignSelf: "flex-start",
    marginTop: 8,
    paddingVertical: 4,
  },
  showMoreText: {
    color: colors.primaryMuted,
    fontSize: 13,
    fontWeight: "700",
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "center",
    padding: 16,
  },
  sheet: {
    width: "100%",
    maxWidth: 430,
    alignSelf: "center",
    maxHeight: "80%",
    backgroundColor: colors.bgSurface,
    borderRadius: radii.lg,
    padding: 16,
    gap: 12,
  },
  sheetScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  sheetTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "700",
  },
  sheetBody: {
    paddingBottom: 16,
  },
  doneBtn: {
    alignItems: "center",
    paddingVertical: 12,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
  },
  doneText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
  priceRow: { flexDirection: "row", alignItems: "center", gap: 8, width: "100%" },
  priceInput: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 0,
    backgroundColor: colors.bgInput,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 14,
  },
  priceSep: { color: colors.muted, fontWeight: "700" },
});
