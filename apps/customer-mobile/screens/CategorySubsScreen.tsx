import React from "react";
import { Pressable, Text, View, StyleSheet } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { iconForCategory, toneForCategory } from "../lib/categoryIcons";
import { imageForCategory } from "../lib/categoryImages";
import { formatCategoryPath, subcategoriesFor } from "../lib/categoryTaxonomy";
import { colors, radii, spacing } from "../theme";

type CategorySubsScreenProps = {
  parentName: string;
  parentOfferCount?: number;
  onBrowseAll: () => void;
  onOpenSubcategory: (categoryPath: string) => void;
};

export function CategorySubsScreen({
  parentName,
  parentOfferCount = 0,
  onBrowseAll,
  onOpenSubcategory,
}: CategorySubsScreenProps) {
  const subs = subcategoriesFor(parentName);
  const photo = imageForCategory(parentName);

  return (
    <View style={styles.root}>
      <Text style={styles.title}>{parentName}</Text>
      <Text style={styles.sub}>Choose a subcategory, or browse everything in this department.</Text>

      <Pressable
        style={styles.row}
        onPress={onBrowseAll}
        accessibilityRole="button"
        accessibilityLabel={`All ${parentName}`}
      >
        {photo ? (
          <Image source={photo} style={styles.thumb} contentFit="cover" />
        ) : (
          <View style={[styles.thumbFallback, { backgroundColor: toneForCategory(parentName, 0) }]}>
            <Ionicons name={iconForCategory(parentName)} size={22} color={colors.chrome} />
          </View>
        )}
        <View style={styles.rowText}>
          <Text style={styles.rowTitle}>All {parentName}</Text>
          <Text style={styles.rowHint}>
            {parentOfferCount > 0 ? `${parentOfferCount} items` : "Browse all"}
          </Text>
        </View>
        <Text style={styles.chevron}>›</Text>
      </Pressable>

      {subs.map((sub, index) => {
        const path = formatCategoryPath(parentName, sub);
        return (
          <Pressable
            key={path}
            style={styles.row}
            onPress={() => onOpenSubcategory(path)}
            accessibilityRole="button"
            accessibilityLabel={sub}
          >
            <View style={[styles.thumbFallback, { backgroundColor: toneForCategory(parentName, index + 1) }]}>
              <Ionicons name={iconForCategory(parentName)} size={22} color={colors.chrome} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{sub}</Text>
              <Text style={styles.rowHint}>In {parentName}</Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.sm },
  title: { fontSize: 20, fontWeight: "700", color: colors.text, letterSpacing: -0.2 },
  sub: { fontSize: 13, color: colors.muted, marginBottom: spacing.sm, marginTop: -4 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgElevated,
  },
  thumb: {
    width: 48,
    height: 48,
    borderRadius: 12,
  },
  thumbFallback: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 15, fontWeight: "600", color: colors.text },
  rowHint: { fontSize: 12, color: colors.muted },
  chevron: { fontSize: 22, color: colors.muted, paddingHorizontal: 4 },
});