import React from "react";
import { Modal, StyleSheet, Text, View } from "react-native";
import { colors, radii, spacing, typography } from "../theme";
import { SecondaryButton } from "./ui";

type BarcodeScannerModalProps = {
  visible: boolean;
  onClose: () => void;
  onScanned: (value: string) => void;
};

/** Web stub — avoids pulling expo-camera / native RN Platform paths into the web bundle. */
export function BarcodeScannerModal({ visible, onClose }: BarcodeScannerModalProps) {
  if (!visible) return null;
  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={typography.section}>Camera scan</Text>
          <Text style={typography.body}>
            Barcode camera scanning is available in the Expo Go / native app. On web, type the EAN in the search box.
          </Text>
          <SecondaryButton label="Close" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.bgSurface,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
});
