/**
 * Expo config for Inficart customer app.
 * After `eas init`, set extra.eas.projectId (or let EAS write it).
 *
 * Android push requires Firebase Cloud Messaging:
 * - Place google-services.json next to this file (or set GOOGLE_SERVICES_JSON), and
 * - Upload an FCM V1 service-account key via `eas credentials -p android`.
 */

const fs = require("fs");
const path = require("path");

const IS_EAS_BUILD = process.env.EAS_BUILD === "true";
/** Hosted under https://nowastemart.com/app/ */
const WEB_BASE = process.env.EXPO_WEB_BASE_URL || "/app";
const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || "";
const GOOGLE_ANDROID_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ||
  "538149771992-vsqome7lqm48bui2i3ahgkpufnkjoag6.apps.googleusercontent.com";

const googleServicesCandidate =
  process.env.GOOGLE_SERVICES_JSON ||
  path.join(__dirname, "google-services.json");
const googleServicesFile = fs.existsSync(googleServicesCandidate)
  ? googleServicesCandidate
  : undefined;

function googleIosUrlScheme(clientId) {
  const suffix = ".apps.googleusercontent.com";
  if (!clientId.endsWith(suffix)) return null;
  return `com.googleusercontent.apps.${clientId.slice(0, -suffix.length)}`;
}

const googleIosScheme = googleIosUrlScheme(GOOGLE_IOS_CLIENT_ID);
const googleAndroidScheme = googleIosUrlScheme(GOOGLE_ANDROID_CLIENT_ID);

const config = {
  expo: {
    name: "Inficart",
    slug: "inficart",
    owner: "nowastemart",
    version: "1.0.10",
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
      versionCode: 30,
      blockedPermissions: [
        "android.permission.READ_MEDIA_IMAGES",
        "android.permission.READ_MEDIA_VIDEO",
        "android.permission.READ_EXTERNAL_STORAGE",
        "android.permission.WRITE_EXTERNAL_STORAGE",
      ],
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
      ...(googleServicesFile ? { googleServicesFile } : {}),
      intentFilters: [
        ...(googleAndroidScheme
          ? [
              {
                action: "VIEW",
                category: ["BROWSABLE", "DEFAULT"],
                data: [{ scheme: googleAndroidScheme }],
              },
            ]
          : []),
        {
          action: "VIEW",
          autoVerify: true,
          category: ["BROWSABLE", "DEFAULT"],
          data: [
            { scheme: "https", host: "www.nowastemart.com", pathPrefix: "/app/join" },
            { scheme: "https", host: "nowastemart.com", pathPrefix: "/app/join" },
          ],
        },
        {
          action: "VIEW",
          category: ["BROWSABLE", "DEFAULT"],
          data: [{ scheme: "nowastemart" }],
        },
      ],
    },
    ios: {
      bundleIdentifier: "com.nowastemart.customer",
      buildNumber: "30",
      supportsTablet: false,
      usesAppleSignIn: true,
      associatedDomains: ["applinks:www.nowastemart.com", "applinks:nowastemart.com"],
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
          android: {
            minSdkVersion: 24,
            compileSdkVersion: 37,
            targetSdkVersion: 36,
            enableMinifyInReleaseBuilds: false,
          },
          ios: {
            deploymentTarget: "16.4",
            useFrameworks: "dynamic",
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
      "expo-apple-authentication",
      [
        "@stripe/stripe-react-native",
        {
          merchantIdentifier: "merchant.com.nowastemart.customer",
          enableGooglePay: true,
        },
      ],
      "./plugins/withAndroidBack",
      [
        "@react-native-google-signin/google-signin",
        {
          iosUrlScheme:
            googleIosScheme ||
            "com.googleusercontent.apps.538149771992-s934ofiimq81s2829jp3ctrfefejqn4m",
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

module.exports = config;
