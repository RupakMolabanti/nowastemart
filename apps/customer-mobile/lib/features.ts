import { Platform } from "react-native";

/**
 * DoorDash delivery is offered in the web app only. iOS and Android store builds hide it
 * unless the build sets EXPO_PUBLIC_DOORDASH_NATIVE=true.
 */
export const DOORDASH_ENABLED =
  Platform.OS === "web" || process.env.EXPO_PUBLIC_DOORDASH_NATIVE === "true";
