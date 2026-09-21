import React from "react";
import { Text, View, StyleSheet } from "react-native";
import { CategoryGrid, type CategoryTileItem } from "../components/CategoryGrid";
import { colors, spacing } from "../theme";

type CategoriesScreenProps = {
  categories: CategoryTileItem[];
  onOpenCategory: (name: string) => void;
};

export function CategoriesScreen({ categories, onOpenCategory }: CategoriesScreenProps) {
  return (
    <View style={styles.root}>
      <Text style={styles.title}>All categories</Text>
      <Text style={styles.sub}>Browse every department — tap one to shop.</Text>
      <CategoryGrid categories={categories} onOpenCategory={onOpenCategory} showCount />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  title: { fontSize: 20, fontWeight: "700", color: colors.text, letterSpacing: -0.2 },
  sub: { fontSize: 13, color: colors.muted, marginTop: -6 },
});