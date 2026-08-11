/**
 * Expo config for NoWasteMart customer app.
 * After `eas init`, set extra.eas.projectId (or let EAS write it).
 */
const IS_EAS_BUILD = process.env.EAS_BUILD === "true";

module.exports = {
  expo: {
    name: "NoWasteMart",
    slug: "nowastemart-customer",
    version: "1.0.0",
    orientation: "portrait",
    userInterfaceStyle: "light",
    icon: "./assets/icon.png",
    scheme: "nowastemart",
    splash: {
      image: "./assets/splash.png",
      resizeMode: "contain",
      backgroundColor: "#FFFFFF",
    },
    android: {
      package: "com.nowastemart.customer",
      versionCode: 1,
      adaptiveIcon: {
        foregroundImage: "./assets/adaptive-icon.png",
        backgroundColor: "#060608",
      },
      permissions: [
        "CAMERA",
        "ACCESS_COARSE_LOCATION",
        "ACCESS_FINE_LOCATION",
        "POST_NOTIFICATIONS",
      ],
    },
    ios: {
      bundleIdentifier: "com.nowastemart.customer",
      buildNumber: "1",
      supportsTablet: false,
      infoPlist: {
        NSCameraUsageDescription:
          "Scan product barcodes to find near-expiry deals.",
        NSLocationWhenInUseUsageDescription:
          "Find participating supermarkets near you and confirm delivery to your address.",
        NSUserNotificationsUsageDescription:
          "Get alerts when your order is accepted, preparing, out for delivery, or delivered.",
      },
    },
    plugins: [
      [
        "expo-camera",
        {
          cameraPermission: "Allow NoWasteMart to scan product barcodes.",
        },
      ],
      [
        "expo-location",
        {
          locationWhenInUsePermission:
            "Allow NoWasteMart to find stores near you and confirm delivery to your address.",
        },
      ],
      "expo-notifications",
    ],
    extra: {
      eas: {
        // Set by `eas init` / EAS dashboard — leave empty until linked.
        projectId: process.env.EAS_PROJECT_ID || undefined,
      },
      apiBaseUrl:
        process.env.EXPO_PUBLIC_API_BASE_URL ||
        (IS_EAS_BUILD
          ? "https://api.nowastemart.com"
          : "http://localhost:5080"),
    },
  },
};
