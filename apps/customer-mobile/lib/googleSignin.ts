import { NativeModules, Platform } from "react-native";

type GoogleUser = {
  idToken?: string | null;
};

type GoogleSigninApi = {
  configure: (options: { webClientId: string; offlineAccess?: boolean }) => void;
  hasPlayServices: (options?: { showPlayServicesUpdateDialog?: boolean }) => Promise<boolean>;
  signIn: () => Promise<GoogleUser>;
  getTokens: () => Promise<{ idToken?: string | null }>;
};

const fallbackStatusCodes = {
  SIGN_IN_CANCELLED: "SIGN_IN_CANCELLED",
  IN_PROGRESS: "IN_PROGRESS",
  PLAY_SERVICES_NOT_AVAILABLE: "PLAY_SERVICES_NOT_AVAILABLE",
};

const unavailable: GoogleSigninApi = {
  configure: () => undefined,
  hasPlayServices: async () => false,
  signIn: async () => {
    throw new Error("Google sign-in is not available on this device.");
  },
  getTokens: async () => ({ idToken: null }),
};

function loadNativeGoogleSignin(): {
  GoogleSignin: GoogleSigninApi;
  statusCodes: typeof fallbackStatusCodes;
} | null {
  // Web and Expo Go have no RNGoogleSignin native module. Importing the package
  // throws in development, and production web then crashes on statusCodes.
  if (Platform.OS === "web" || !NativeModules.RNGoogleSignin) return null;
  try {
    // Native Android/iOS builds only.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("@react-native-google-signin/google-signin") as {
      GoogleSignin: GoogleSigninApi;
      statusCodes: typeof fallbackStatusCodes;
    };
    return mod;
  } catch {
    return null;
  }
}

const loaded = loadNativeGoogleSignin();

export const GoogleSignin: GoogleSigninApi = loaded?.GoogleSignin ?? unavailable;
export const statusCodes = loaded?.statusCodes ?? fallbackStatusCodes;
