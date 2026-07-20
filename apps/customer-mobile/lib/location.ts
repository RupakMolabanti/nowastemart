import * as Location from "expo-location";
import { Linking } from "react-native";

export type LocationFixResult =
  | { ok: true; latitude: number; longitude: number; accuracy?: number | null }
  | { ok: false; reason: "services_disabled" | "permission_denied" | "unavailable" | "inaccurate"; message: string };

export async function openAppSettings() {
  await Linking.openSettings();
}

export async function getLocationFix(options?: {
  highAccuracy?: boolean;
  maxAccuracyMeters?: number;
}): Promise<LocationFixResult> {
  const highAccuracy = options?.highAccuracy ?? false;
  const maxAccuracy = options?.maxAccuracyMeters ?? 150;

  try {
    const servicesOn = await Location.hasServicesEnabledAsync();
    if (!servicesOn) {
      return {
        ok: false,
        reason: "services_disabled",
        message: "Location services are turned off. Enable GPS in system settings, then try again.",
      };
    }

    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) {
      return {
        ok: false,
        reason: "permission_denied",
        message: permission.canAskAgain
          ? "Location permission is needed to find nearby stores and confirm delivery."
          : "Location permission is blocked. Open Settings and allow location for NoWasteMart.",
      };
    }

    const position = await Location.getCurrentPositionAsync({
      accuracy: highAccuracy ? Location.Accuracy.High : Location.Accuracy.Balanced,
    });

    const { latitude, longitude, accuracy } = position.coords;
    if (accuracy != null && accuracy > maxAccuracy) {
      return {
        ok: false,
        reason: "inaccurate",
        message: `GPS accuracy is low (±${Math.round(accuracy)} m). Move outdoors or enter the address manually.`,
      };
    }

    return { ok: true, latitude, longitude, accuracy };
  } catch {
    return {
      ok: false,
      reason: "unavailable",
      message: "Could not read your location. Check GPS is on, or search / enter the address manually.",
    };
  }
}
