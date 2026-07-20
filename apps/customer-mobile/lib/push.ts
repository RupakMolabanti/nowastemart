import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === "web") return false;

  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;

  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

export async function registerForPushNotifications(
  authedFetch: (path: string, init?: RequestInit) => Promise<Response>
): Promise<string | null> {
  if (Platform.OS === "web") return null;
  if (!Device.isDevice) return null;

  const granted = await ensureNotificationPermission();
  if (!granted) return null;

  const tokenResponse = await Notifications.getExpoPushTokenAsync();
  const token = tokenResponse.data;
  if (!token) return null;

  await authedFetch(`/api/customer/push-token`, {
    method: "POST",
    body: JSON.stringify({
      expoPushToken: token,
      platform: Platform.OS,
    }),
  });

  return token;
}
