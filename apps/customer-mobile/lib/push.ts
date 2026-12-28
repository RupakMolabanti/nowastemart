import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

const ORDER_CHANNEL = "orders";
const DEAL_CHANNEL = "deals";
const PROJECT_ID =
  Constants.expoConfig?.extra?.eas?.projectId ??
  Constants.easConfig?.projectId ??
  "55974703-483c-42c5-b764-7c57ed0901f3";

let registeredToken: string | null = null;

export type PushRegistrationResult = {
  token: string | null;
  permissionGranted: boolean;
  /** Why registration did not complete when permission was granted. */
  reason?: "web" | "simulator" | "denied" | "fcm_missing" | "api_failed" | "token_failed";
};

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export function hasRegisteredPushToken() {
  return Boolean(registeredToken);
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === "web") return false;

  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;

  const requested = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: false, allowSound: true },
  });
  return requested.granted;
}

async function ensureAndroidOrderChannel() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(ORDER_CHANNEL, {
    name: "Order updates",
    importance: Notifications.AndroidImportance.MAX,
    sound: "default",
    vibrationPattern: [0, 250, 250, 250],
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
  await Notifications.setNotificationChannelAsync(DEAL_CHANNEL, {
    name: "Deals and reminders",
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: "default",
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
}

export async function registerForPushNotifications(
  authedFetch: (path: string, init?: RequestInit) => Promise<Response>
): Promise<PushRegistrationResult> {
  if (Platform.OS === "web") {
    return { token: null, permissionGranted: false, reason: "web" };
  }
  if (!Device.isDevice) {
    return { token: null, permissionGranted: false, reason: "simulator" };
  }

  await ensureAndroidOrderChannel();
  const granted = await ensureNotificationPermission();
  if (!granted) {
    return { token: null, permissionGranted: false, reason: "denied" };
  }

  let token: string | null = null;
  try {
    const tokenResponse = await Notifications.getExpoPushTokenAsync({ projectId: PROJECT_ID });
    token = tokenResponse.data || null;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    // Android needs google-services.json in the native build + an FCM key on the Expo project.
    if (/FirebaseApp is not initialized|fcm-credentials|Default FirebaseApp|FCM|Firebase/i.test(message)) {
      if (__DEV__) {
        console.warn("[push] Expo token unavailable — FCM/Firebase not configured:", message);
      }
      return { token: null, permissionGranted: true, reason: "fcm_missing" };
    }
    if (__DEV__) {
      console.warn("[push] getExpoPushTokenAsync failed:", message);
    }
    return { token: null, permissionGranted: true, reason: "token_failed" };
  }
  if (!token) {
    return { token: null, permissionGranted: true, reason: "token_failed" };
  }

  const res = await authedFetch(`/api/customer/push-token`, {
    method: "POST",
    body: JSON.stringify({
      expoPushToken: token,
      platform: Platform.OS,
    }),
  });
  if (!res.ok) {
    if (__DEV__) {
      console.warn("[push] Failed to save push token:", res.status);
    }
    return { token: null, permissionGranted: true, reason: "api_failed" };
  }

  registeredToken = token;
  return { token, permissionGranted: true };
}
