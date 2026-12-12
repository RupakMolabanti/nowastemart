import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import {
  applyProductFilters,
  DEFAULT_PRODUCT_FILTERS,
  filtersAreActive,
  type ProductFilterState,
  type ProductSortBy,
  type FilterableOffer,
} from "../lib/productFilters";
import { ALL_CATEGORY_PARENTS } from "../lib/categoryIcons";
import { colors, radii, spacing, fonts } from "../theme";

const SORT_OPTIONS: { key: ProductSortBy; label: string }[] = [
  { key: "featured", label: "Featured" },
  { key: "priceAsc", label: "Price low-high" },
  { key: "priceDesc", label: "Price high-low" },
  { key: "nameAsc", label: "Name A-Z" },
  { key: "discountDesc", label: "Best deal" },
];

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
  /** Load the whole department instead of filtering only the products already on screen. */
  onSelectCategory?: (category: string) => void;
  children: (filtered: T[]) => React.ReactNode;
};

export function ProductFilters<T extends FilterableOffer>({
  offers,
  categories: categoriesProp,
  value,
  onChange,
  hideCategoryFilter,
  activeCategory,
  onClearCategory,
  onSelectCategory,
  children,
}: ProductFiltersProps<T>) {
  const [open, setOpen] = useState(false);
  const [internal, setInternal] = useState<ProductFilterState>(DEFAULT_PRODUCT_FILTERS);
  const filters = value ?? internal;

  const setFilters = (next: ProductFilterState) => {
    if (onChange) onChange(next);
    else setInternal(next);
  };

  // Always use the same parent departments as Shop by category (not random leaf names from the page).
  const categories = categoriesProp?.length ? categoriesProp : ALL_CATEGORY_PARENTS;
  const selectedCategory = filters.category ?? (activeCategory?.trim() || null);

  const effectiveFilters = useMemo(
    () => (hideCategoryFilter ? { ...filters, category: null } : filters),
    [filters, hideCategoryFilter]
  );

  const filtered = useMemo(
    () => applyProductFilters(offers, effectiveFilters),
    [offers, effectiveFilters]
  );
  const active = filtersAreActive(effectiveFilters);

  return (
    <View style={styles.wrap}>
      <View style={styles.toolbar}>
        <Pressable
          onPress={() => setOpen((v) => !v)}
          style={[styles.filterBtn, (open || active) && styles.filterBtnActive]}
        >
          <Text style={[styles.filterBtnText, (open || active) && styles.filterBtnTextActive]}>
            Filters{active ? " on" : ""}
          </Text>
        </Pressable>
        {active ? (
          <Pressable
            onPress={() => setFilters({ ...DEFAULT_PRODUCT_FILTERS })}
            style={styles.clearBtn}
            hitSlop={8}
          >
            <Text style={styles.clearText}>Clear</Text>
          </Pressable>
        ) : null}
      </View>

      {open ? (
        <View style={styles.panel}>
          <Text style={styles.sectionLabel}>Sort by</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {SORT_OPTIONS.map((opt) => {
              const on = filters.sortBy === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => setFilters({ ...filters, sortBy: opt.key })}
                  style={[styles.chip, on && styles.chipActive]}
                >
                  <Text style={[styles.chipText, on && styles.chipTextActive]}>{opt.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {!hideCategoryFilter ? (
            <>
              <Text style={styles.sectionLabel}>Category</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll} contentContainerStyle={styles.chipRow}>
                <Pressable
                  onPress={() => {
                    if (activeCategory && onClearCategory) {
                      onClearCategory();
                      return;
                    }
                    setFilters({ ...filters, category: null });
                  }}
                  style={[styles.chip, !selectedCategory && styles.chipActive]}
                >
                  <Text style={[styles.chipText, !selectedCategory && styles.chipTextActive]}>All</Text>
                </Pressable>
                {categories.map((cat) => {
                  const on = selectedCategory === cat;
                  return (
                    <Pressable
                      key={cat}
                      onPress={() => {
                        if (onSelectCategory) {
                          if (on && onClearCategory) onClearCategory();
                          else onSelectCategory(cat);
                          return;
                        }
                        setFilters({ ...filters, category: on ? null : cat });
                      }}
                      style={[styles.chip, on && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, on && styles.chipTextActive]}>{cat}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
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
    fontFamily: fonts.bold,
  },
  filterBtnTextActive: {
    color: colors.primaryMuted,
  },
  clearBtn: { paddingVertical: 6, paddingHorizontal: 4 },
  clearText: { color: colors.primary, fontSize: 13, fontFamily: fonts.bold },
  panel: {
    gap: 8,
    padding: 12,
    borderRadius: radii.md,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.borderAccent,
    zIndex: 3,
  },
  sectionLabel: {
    color: colors.text,
    fontSize: 12,
    fontFamily: fonts.bold,
    marginTop: 4,
  },
  chipScroll: { minHeight: 40 },
  chipRow: { gap: 8, paddingVertical: 2, alignItems: "center" },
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
  chipText: { color: colors.muted, fontSize: 12, fontFamily: fonts.semibold },
  chipTextActive: { color: colors.primaryMuted },
  priceRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  priceInput: {
    flex: 1,
    backgroundColor: colors.bgInput,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 14,
  },
  priceSep: { color: colors.muted, fontFamily: fonts.bold },
});
