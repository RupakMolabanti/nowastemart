import { Platform } from "react-native";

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

function cancelledError() {
  const error = new Error("Google sign-in was cancelled.") as Error & { code: string };
  error.code = fallbackStatusCodes.SIGN_IN_CANCELLED;
  return error;
}

function loadNativeGoogleSignin(): {
  GoogleSignin: GoogleSigninApi;
  statusCodes: typeof fallbackStatusCodes;
} | null {
  // Web has no native Google module. New Architecture does not always expose
  // RNGoogleSignin on NativeModules, so load the package and catch a missing module.
  if (Platform.OS === "web") return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("@react-native-google-signin/google-signin") as {
      GoogleSignin: {
        configure: GoogleSigninApi["configure"];
        hasPlayServices: GoogleSigninApi["hasPlayServices"];
        signIn: () => Promise<{ type: string; data?: { idToken?: string | null } }>;
        getTokens: GoogleSigninApi["getTokens"];
      };
      statusCodes: typeof fallbackStatusCodes;
    };
    return {
      statusCodes: mod.statusCodes ?? fallbackStatusCodes,
      GoogleSignin: {
        configure: (options) => mod.GoogleSignin.configure(options),
        hasPlayServices: (options) => mod.GoogleSignin.hasPlayServices(options),
        getTokens: () => mod.GoogleSignin.getTokens(),
        signIn: async () => {
          const response = await mod.GoogleSignin.signIn();
          if (response.type !== "success") throw cancelledError();
          return { idToken: response.data?.idToken ?? null };
        },
      },
    };
  } catch {
    return null;
  }
}

const loaded = loadNativeGoogleSignin();

export const GoogleSignin: GoogleSigninApi = loaded?.GoogleSignin ?? unavailable;
export const statusCodes = loaded?.statusCodes ?? fallbackStatusCodes;
