import React, { useEffect, useState } from "react";
import { Keyboard, Linking, Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { colors, radii, spacing, typography, fonts } from "../theme";
import { PrimaryButton, SecondaryButton } from "./ui";

type BarcodeScannerModalProps = {
  visible: boolean;
  onClose: () => void;
  onScanned: (value: string) => void;
};

export function BarcodeScannerModal({ visible, onClose, onScanned }: BarcodeScannerModalProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setScanned(false);
    // Search TextInput focus can leave the keyboard above this Modal on iOS.
    Keyboard.dismiss();
  }, [visible]);

  if (Platform.OS === "web") {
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

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.nativeWrap}>
        {!permission?.granted ? (
          <View style={styles.permissionBox}>
            <Text style={typography.section}>Camera access</Text>
            <Text style={typography.body}>
              {permission?.canAskAgain === false
                ? "Camera permission is blocked. Open Settings and allow camera for Inficart."
                : "Allow camera access to scan product barcodes."}
            </Text>
            <View style={styles.permissionActions}>
              <PrimaryButton
                label={permission?.canAskAgain === false ? "Open Settings" : "Allow camera"}
                onPress={() => {
                  if (permission?.canAskAgain === false) {
                    void Linking.openSettings();
                  } else {
                    void requestPermission();
                  }
                }}
              />
              <SecondaryButton label="Cancel" onPress={onClose} />
            </View>
          </View>
        ) : (
          <>
            <CameraView
              style={StyleSheet.absoluteFill}
              barcodeScannerSettings={{ barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e", "code128"] }}
              onBarcodeScanned={
                scanned
                  ? undefined
                  : ({ data }) => {
                      setScanned(true);
                      onScanned(data);
                      onClose();
                    }
              }
            />
            <View style={styles.overlay}>
              <Text style={styles.hint}>Point at a product barcode</Text>
              <Pressable onPress={onClose} style={styles.closeBtn}>
                <Text style={styles.closeText}>Close</Text>
              </Pressable>
            </View>
          </>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.bgSurface,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  nativeWrap: {
    flex: 1,
    backgroundColor: "#000",
  },
  permissionBox: {
    flex: 1,
    justifyContent: "center",
    padding: spacing.lg,
    gap: spacing.sm,
    backgroundColor: colors.bg,
  },
  permissionActions: {
    alignSelf: "stretch",
    gap: spacing.sm,
  },
  overlay: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 40,
    alignItems: "center",
    gap: spacing.md,
  },
  hint: {
    color: "#fff",
    fontSize: 16,
    fontFamily: fonts.semibold,
    backgroundColor: "rgba(0,0,0,0.45)",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radii.pill,
  },
  closeBtn: {
    backgroundColor: colors.bgSurface,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: radii.pill,
  },
  closeText: {
    color: colors.primary,
    fontFamily: fonts.bold,
  },
});
