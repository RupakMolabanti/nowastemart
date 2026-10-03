import React from "react";
import { Pressable, Text, View, StyleSheet } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { iconForCategory, shortCategoryLabel, toneForCategory } from "../lib/categoryIcons";
import { imageForCategory } from "../lib/categoryImages";
import { colors } from "../theme";

export type CategoryTileItem = { name: string; offerCount: number; label?: string };

export function CategoryTile({
  category,
  index,
  onPress,
  showCount,
}: {
  category: CategoryTileItem;
  index: number;
  onPress: () => void;
  showCount?: boolean;
}) {
  const photo = imageForCategory(category.name);

  return (
    <Pressable
      style={styles.tile}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={category.name}
    >
      {photo ? (
        <View style={styles.photoCard}>
          <Image source={photo} style={styles.photo} contentFit="cover" transition={150} />
        </View>
      ) : (
        <View style={[styles.card, { backgroundColor: toneForCategory(category.name, index) }]}>
          <View style={styles.iconHalo}>
            <Ionicons name={iconForCategory(category.name)} size={28} color={colors.chrome} />
          </View>
        </View>
      )}
      <Text style={styles.label} numberOfLines={2}>
        {category.label ?? shortCategoryLabel(category.name)}
      </Text>
      {showCount ? (
        <Text style={styles.count} numberOfLines={1}>
          {category.offerCount > 0 ? `${category.offerCount} items` : "Browse"}
        </Text>
      ) : null}
    </Pressable>
  );
}

export function CategoryGrid({
  categories,
  onOpenCategory,
  showCount,
}: {
  categories: CategoryTileItem[];
  onOpenCategory: (name: string) => void;
  showCount?: boolean;
}) {
  return (
    <View style={styles.grid}>
      {categories.map((cat, index) => (
        <CategoryTile
          key={cat.name}
          category={cat}
          index={index}
          showCount={showCount}
          onPress={() => onOpenCategory(cat.name)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: -5,
    paddingBottom: 4,
  },
  tile: {
    width: "25%",
    paddingHorizontal: 5,
    paddingBottom: 16,
    alignItems: "center",
    overflow: "visible",
  },
  card: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  photoCard: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 999,
    overflow: "hidden",
    backgroundColor: colors.bgMuted,
  },
  photo: {
    width: "100%",
    height: "100%",
  },
  iconHalo: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.72)",
  },
  label: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: "600",
    color: colors.text,
    textAlign: "center",
    lineHeight: 15,
    minHeight: 30,
    width: "100%",
  },
  count: {
    marginTop: 2,
    fontSize: 10,
    color: colors.muted,
    textAlign: "center",
  },
});
