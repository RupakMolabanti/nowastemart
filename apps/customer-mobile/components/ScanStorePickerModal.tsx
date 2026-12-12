import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { formatFixed } from "../lib/currency";
import { colors, radii, typography, fonts } from "../theme";
import type { NormalizedStore } from "../lib/normalize";

export type ScanStoreChoice = {
  storeId: string;
  name: string;
  subtitle?: string;
  distanceKm?: number;
};

type ScanStorePickerModalProps = {
  visible: boolean;
  barcode: string;
  nearbyStores: NormalizedStore[];
  nearbyLoading: boolean;
  nearbyError?: string | null;
  onClose: () => void;
  onSelect: (store: ScanStoreChoice) => void;
  onSearchStores: (query: string) => Promise<ScanStoreChoice[]>;
};

export function ScanStorePickerModal({
  visible,
  barcode,
  nearbyStores,
  nearbyLoading,
  nearbyError,
  onClose,
  onSelect,
  onSearchStores,
}: ScanStorePickerModalProps) {
  const [query, setQuery] = useState("");
  const [typedResults, setTypedResults] = useState<ScanStoreChoice[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!visible) {
      setQuery("");
      setTypedResults([]);
      setSearching(false);
    }
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const term = query.trim();
    if (term.length < 2) {
      setTypedResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const t = setTimeout(() => {
      void onSearchStores(term)
        .then((rows) => {
          if (!cancelled) setTypedResults(rows);
        })
        .catch(() => {
          if (!cancelled) setTypedResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, visible, onSearchStores]);

  const nearbyChoices = useMemo<ScanStoreChoice[]>(
    () =>
      nearbyStores.map((s) => ({
        storeId: s.storeId,
        name: s.name,
        subtitle: [s.city, s.addressLine1].filter(Boolean).join(" 뿯½ ") || undefined,
        distanceKm: s.distanceKm,
      })),
    [nearbyStores]
  );

  const filteredNearby = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return nearbyChoices;
    return nearbyChoices.filter(
      (s) =>
        s.name.toLowerCase().includes(term) ||
        (s.subtitle ?? "").toLowerCase().includes(term)
    );
  }, [nearbyChoices, query]);

  const showTyped = query.trim().length >= 2;
  const list = showTyped
    ? mergeStoreChoices(filteredNearby, typedResults)
    : nearbyChoices;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <SafeAreaView style={styles.sheet}>
          <Text style={typography.section}>Which store?</Text>
          <Text style={typography.body}>
            Scanned {barcode}. Pick a nearby store, or type the store name.
          </Text>

          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Store name"
            placeholderTextColor={colors.muted}
            autoCapitalize="words"
            autoCorrect={false}
            style={styles.input}
          />

          {nearbyError ? <Text style={styles.error}>{nearbyError}</Text> : null}

          <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
            {nearbyLoading || searching ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator color={colors.primary} />
                <Text style={typography.caption}>
                  {nearbyLoading ? "Finding stores near you…" : "Searching stores…"}
                </Text>
              </View>
            ) : null}

            {!nearbyLoading && !searching && list.length === 0 ? (
              <Text style={typography.body}>
                {showTyped
                  ? "No matching stores. Try another name."
                  : "No nearby stores found. Type a store name to search."}
              </Text>
            ) : null}

            {list.map((store) => (
              <Pressable
                key={store.storeId}
                onPress={() => onSelect(store)}
                style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                accessibilityRole="button"
                accessibilityLabel={store.name}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.rowTitle}>{store.name}</Text>
                  {store.subtitle ? (
                    <Text style={typography.caption}>{store.subtitle}</Text>
                  ) : null}
                </View>
                {formatFixed(store.distanceKm, 1) ? (
                  <Text style={styles.distance}>{formatFixed(store.distanceKm, 1)} km</Text>
                ) : null}
              </Pressable>
            ))}
          </ScrollView>

          <Pressable onPress={onClose} style={styles.cancel} accessibilityRole="button">
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function mergeStoreChoices(primary: ScanStoreChoice[], secondary: ScanStoreChoice[]) {
  const seen = new Set(primary.map((s) => s.storeId));
  const extra = secondary.filter((s) => s.storeId && !seen.has(s.storeId));
  return [...primary, ...extra];
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "flex-start",
  },
  sheet: {
    backgroundColor: colors.bgSurface,
    borderBottomLeftRadius: radii.lg,
    borderBottomRightRadius: radii.lg,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
    gap: 12,
    maxHeight: "70%",
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgInput,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.text,
    fontSize: 16,
  },
  list: {
    maxHeight: 360,
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowPressed: {
    opacity: 0.7,
  },
  rowTitle: {
    ...typography.body,
    fontFamily: fonts.bold,
    color: colors.text,
  },
  distance: {
    ...typography.caption,
    color: colors.primaryMuted,
    fontFamily: fonts.bold,
  },
  error: {
    ...typography.caption,
    color: colors.error,
  },
  cancel: {
    alignItems: "center",
    paddingVertical: 10,
  },
  cancelText: {
    ...typography.body,
    color: colors.muted,
    fontFamily: fonts.semibold,
  },
});
