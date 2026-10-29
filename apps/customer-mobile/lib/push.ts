import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

const ORDER_CHANNEL = "orders";
const PROJECT_ID =
  Constants.expoConfig?.extra?.eas?.projectId ??
  Constants.easConfig?.projectId ??
  "55974703-483c-42c5-b764-7c57ed0901f3";

let registeredToken: string | null = null;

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
}

export async function registerForPushNotifications(
  authedFetch: (path: string, init?: RequestInit) => Promise<Response>
): Promise<string | null> {
  if (Platform.OS === "web") return null;
  if (!Device.isDevice) return null;

  await ensureAndroidOrderChannel();
  const granted = await ensureNotificationPermission();
  if (!granted) return null;

  let token: string | null = null;
  try {
    const tokenResponse = await Notifications.getExpoPushTokenAsync({ projectId: PROJECT_ID });
    token = tokenResponse.data || null;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    // Android needs google-services.json + FCM in the store build. Fail quietly until that is set up.
    if (/FirebaseApp is not initialized|fcm-credentials|Default FirebaseApp/i.test(message)) {
      return null;
    }
    throw err;
  }
  if (!token) return null;

  const res = await authedFetch(`/api/customer/push-token`, {
    method: "POST",
    body: JSON.stringify({
      expoPushToken: token,
      platform: Platform.OS,
    }),
  });
  if (!res.ok) return null;

  registeredToken = token;
  return token;
}
