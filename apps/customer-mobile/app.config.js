/**
 * Expo config for Inficart customer app.
 * After `eas init`, set extra.eas.projectId (or let EAS write it).
 */
const { withAndroidManifest } = require("@expo/config-plugins");

const IS_EAS_BUILD = process.env.EAS_BUILD === "true";
/** Hosted under https://nowastemart.com/app/ */
const WEB_BASE = process.env.EXPO_WEB_BASE_URL || "/app";
const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || "";

function googleIosUrlScheme(clientId) {
  const suffix = ".apps.googleusercontent.com";
  if (!clientId.endsWith(suffix)) return null;
  return `com.googleusercontent.apps.${clientId.slice(0, -suffix.length)}`;
}

const googleIosScheme = googleIosUrlScheme(GOOGLE_IOS_CLIENT_ID);

const config = {
  expo: {
    name: "Inficart",
    slug: "inficart",
    owner: "nowastemart",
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
      versionCode: 8,
      adaptiveIcon: {
        foregroundImage: "./assets/adaptive-icon.png",
        backgroundColor: "#FFFFFF",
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
      buildNumber: "10",
      supportsTablet: false,
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
        NSCameraUsageDescription:
          "Scan product barcodes to find near-expiry deals.",
        NSLocationWhenInUseUsageDescription:
          "Find participating supermarkets near you and confirm delivery to your address.",
        NSUserNotificationsUsageDescription:
          "Get alerts when your order is accepted, preparing, out for delivery, or delivered.",
        NSPhotoLibraryUsageDescription:
          "Allow Inficart to attach a photo when you request a return.",
        ...(googleIosScheme
          ? { CFBundleURLTypes: [{ CFBundleURLSchemes: [googleIosScheme] }] }
          : {}),
      },
    },
    web: {
      bundler: "metro",
      output: "single",
      favicon: "./assets/icon.png",
      name: "Inficart",
      shortName: "Inficart",
      lang: "en",
      themeColor: "#F59E0B",
      backgroundColor: "#FFFFFF",
      display: "standalone",
      orientation: "portrait",
    },
    experiments: {
      baseUrl: WEB_BASE,
    },
    plugins: [
      [
        "expo-build-properties",
        {
          ios: {
            deploymentTarget: "15.0",
          },
        },
      ],
      [
        "expo-camera",
        {
          cameraPermission: "Allow Inficart to scan product barcodes.",
        },
      ],
      [
        "expo-image-picker",
        {
          photosPermission: "Allow Inficart to attach a photo when you request a return.",
        },
      ],
      [
        "expo-location",
        {
          locationWhenInUsePermission:
            "Allow Inficart to find stores near you and confirm delivery to your address.",
        },
      ],
      "expo-notifications",
      [
        "@stripe/stripe-react-native",
        {
          merchantIdentifier: "merchant.com.nowastemart.customer",
          enableGooglePay: true,
        },
      ],
    ],
    extra: {
      eas: {
        projectId:
          process.env.EAS_PROJECT_ID || "55974703-483c-42c5-b764-7c57ed0901f3",
      },
      apiBaseUrl:
        process.env.EXPO_PUBLIC_API_BASE_URL ||
        (IS_EAS_BUILD
          ? "https://api.nowastemart.com"
          : "http://localhost:5080"),
    },
  },
};

/** Android 13+ predictive back closes the activity before JS can handle the gesture. */
module.exports = withAndroidManifest(config, (config) => {
  const application = config.modResults.manifest.application?.[0];
  if (application?.$) {
    application.$["android:enableOnBackInvokedCallback"] = "false";
  }
  return config;
});
