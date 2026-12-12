import React from "react";
import { Text, View, StyleSheet } from "react-native";
import { CategoryGrid, type CategoryTileItem } from "../components/CategoryGrid";
import { colors, spacing, fonts } from "../theme";

type CategoriesScreenProps = {
  categories: CategoryTileItem[];
  onOpenCategory: (name: string) => void;
};

export function CategoriesScreen({ categories, onOpenCategory }: CategoriesScreenProps) {
  return (
    <View style={styles.root}>
      <Text style={styles.title}>All categories</Text>
      <Text style={styles.sub}>Tap a department — then pick a subcategory when available.</Text>
      <CategoryGrid categories={categories} onOpenCategory={onOpenCategory} showCount />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  title: { fontSize: 20, fontFamily: fonts.bold, color: colors.text, letterSpacing: -0.2 },
  sub: { fontSize: 13, color: colors.muted, marginTop: -6 },
});