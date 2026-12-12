import React, { useEffect, useState } from "react";
import { Alert, Linking, Platform, Pressable, Text, View } from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import * as Google from "expo-auth-session/providers/google";
import * as WebBrowser from "expo-web-browser";
import { GoogleSignin, statusCodes } from "@react-native-google-signin/google-signin";
import { AuthHero } from "../components/layout";
import {
  ButtonRow,
  Card,
  PremiumInput,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
} from "../components/ui";
import { LEGAL_PRIVACY_URL, LEGAL_TERMS_URL } from "../lib/brand";
import { colors, radii, typography, fonts } from "../theme";
import type { AuthScreenName } from "./types";

WebBrowser.maybeCompleteAuthSession();

const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? "";
const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? "";
const GOOGLE_ANDROID_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ?? "";

let androidGoogleConfigured = false;

function ensureAndroidGoogleConfigured() {
  if (androidGoogleConfigured || !GOOGLE_WEB_CLIENT_ID) return;
  GoogleSignin.configure({
    webClientId: GOOGLE_WEB_CLIENT_ID,
    offlineAccess: false,
  });
  androidGoogleConfigured = true;
}

function platformGoogleClientId(): string {
  if (Platform.OS === "android") return GOOGLE_ANDROID_CLIENT_ID || GOOGLE_WEB_CLIENT_ID;
  if (Platform.OS === "ios") return GOOGLE_IOS_CLIENT_ID;
  return GOOGLE_WEB_CLIENT_ID;
}

function googleRedirectUri(clientId: string): string | undefined {
  const suffix = ".apps.googleusercontent.com";
  if (!clientId.endsWith(suffix)) return undefined;
  return `com.googleusercontent.apps.${clientId.slice(0, -suffix.length)}:/oauthredirect`;
}

type AuthScreenProps = {
  screen: AuthScreenName;
  email: string;
  password: string;
  fullName: string;
  phoneNumber: string;
  otp: string;
  registrationOtpSent: boolean;
  /** Email already belongs to a Google/Apple account: the code adds a password to it, details are kept. */
  registrationAddPassword?: boolean;
  registrationLinkProvider?: string;
  loading: boolean;
  error?: string | null;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onFullNameChange: (value: string) => void;
  onPhoneChange: (value: string) => void;
  onOtpChange: (value: string) => void;
  onLogin: () => void;
  onRegister: () => void;
  onResendRegistrationOtp: () => void;
  onForgotPassword: () => void;
  onSwitchScreen: (screen: AuthScreenName) => void;
  onGoogleIdToken: (idToken: string) => void;
  onAppleSignIn: (identityToken: string, fullName?: string | null, email?: string | null) => void;
  onContinueBrowsing?: () => void;
};

function GoogleContinueButton({
  disabled,
  onIdToken,
  onPress,
}: {
  disabled: boolean;
  onIdToken: (idToken: string) => void;
  onPress: (prompt: () => void) => void;
}) {
  const platformId = platformGoogleClientId();
  const iosRedirectUri = Platform.OS === "ios" ? googleRedirectUri(GOOGLE_IOS_CLIENT_ID) : undefined;
  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    webClientId: Platform.OS === "web" ? platformId : GOOGLE_WEB_CLIENT_ID || undefined,
    iosClientId: Platform.OS === "ios" ? platformId : GOOGLE_IOS_CLIENT_ID || undefined,
    androidClientId: Platform.OS === "android" ? platformId : GOOGLE_ANDROID_CLIENT_ID || undefined,
    ...(iosRedirectUri ? { redirectUri: iosRedirectUri } : {}),
  });

  useEffect(() => {
    if (Platform.OS === "android") return;
    if (response?.type !== "success") return;
    const idToken =
      (response.params as { id_token?: string })?.id_token ??
      (response.authentication as { idToken?: string } | null)?.idToken;
    if (idToken) onIdToken(idToken);
  }, [response, onIdToken]);

  async function signInWithNativeAndroid() {
    try {
      ensureAndroidGoogleConfigured();
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const userInfo = await GoogleSignin.signIn();
      const idToken = userInfo.idToken ?? (await GoogleSignin.getTokens()).idToken;
      if (!idToken) {
        Alert.alert("Google sign-in", "Google did not return an ID token. Try again.");
        return;
      }
      onIdToken(idToken);
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === statusCodes.SIGN_IN_CANCELLED || code === statusCodes.IN_PROGRESS) return;
      if (code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        Alert.alert("Google Play Services", "Update Google Play Services, then try again.");
        return;
      }
      Alert.alert(
        "Google sign-in",
        "Could not sign in with Google. Check that this app's SHA-1 fingerprint is on the Android OAuth client in Google Cloud."
      );
    }
  }

  const ready = Platform.OS === "android" ? Boolean(GOOGLE_WEB_CLIENT_ID) : Boolean(request);

  return (
    <SecondaryButton
      label="Continue with Google"
      disabled={disabled || !ready}
      onPress={() =>
        onPress(() => {
          if (Platform.OS === "android") void signInWithNativeAndroid();
          else void promptAsync();
        })
      }
    />
  );
}

function authTitle(screen: AuthScreenName): string {
  if (screen === "login") return "Sign in";
  if (screen === "register") return "Create account";
  return "Reset password";
}

function AppleContinueButton({
  disabled,
  onSignIn,
  onPress,
}: {
  disabled: boolean;
  onSignIn: (identityToken: string, fullName?: string | null, email?: string | null) => void;
  onPress: (prompt: () => void) => void;
}) {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    if (Platform.OS !== "ios") return;
    void AppleAuthentication.isAvailableAsync().then(setAvailable).catch(() => setAvailable(false));
  }, []);

  if (Platform.OS !== "ios" || !available) return null;

  async function signInWithApple() {
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!credential.identityToken) {
        Alert.alert("Sign in with Apple", "Apple did not return an identity token. Try again.");
        return;
      }
      const nameParts = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean);
      const fullName = nameParts.length ? nameParts.join(" ") : null;
      onSignIn(credential.identityToken, fullName, credential.email ?? null);
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === "ERR_REQUEST_CANCELED" || code === "ERR_CANCELED") return;
      Alert.alert("Sign in with Apple", "Could not sign in with Apple. Try again.");
    }
  }

  return (
    <AppleAuthentication.AppleAuthenticationButton
      buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
      buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
      cornerRadius={radii.md}
      style={{ width: "100%", height: 48, opacity: disabled ? 0.5 : 1 }}
      onPress={() => {
        if (disabled) return;
        onPress(() => {
          void signInWithApple();
        });
      }}
    />
  );
}

export function AuthScreen({
  screen,
  email,
  password,
  fullName,
  phoneNumber,
  otp,
  registrationOtpSent,
  registrationAddPassword = false,
  registrationLinkProvider = "Google",
  loading,
  onEmailChange,
  onPasswordChange,
  onFullNameChange,
  onPhoneChange,
  onOtpChange,
  onLogin,
  onRegister,
  onResendRegistrationOtp,
  onForgotPassword,
  onSwitchScreen,
  onGoogleIdToken,
  onAppleSignIn,
  onContinueBrowsing,
}: AuthScreenProps) {
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [legalHint, setLegalHint] = useState<string | null>(null);
  const addingPassword = screen === "register" && registrationOtpSent && registrationAddPassword;

  useEffect(() => {
    if (screen !== "register") {
      setAcceptedLegal(false);
      setLegalHint(null);
    }
  }, [screen]);

  function requireLegalAcceptance(action: () => void) {
    if (screen === "register" && !acceptedLegal) {
      setLegalHint("Please accept the Privacy Policy and Terms of Use to continue.");
      return;
    }
    setLegalHint(null);
    action();
  }

  return (
    <>
      <AuthHero />
      <Card>
        <Text style={typography.label}>Account</Text>
        <SectionTitle>{authTitle(screen)}</SectionTitle>
        {screen === "register" ? (
          <Text style={typography.body}>
            {addingPassword
              ? `This email already has an account with ${registrationLinkProvider} sign-in. Choose a password to add email sign-in to the same account. Your name and phone stay as they are.`
              : "Create your customer account. Password needs 8+ characters with upper, lower, and a number."}
          </Text>
        ) : null}
        {screen === "register" && !addingPassword ? (
          <PremiumInput value={fullName} onChangeText={onFullNameChange} placeholder="Full name" autoCapitalize="words" />
        ) : null}
        <PremiumInput
          value={email}
          onChangeText={onEmailChange}
          placeholder="Email"
          keyboardType="email-address"
          autoCapitalize="none"
        />
        {screen === "register" && !addingPassword ? (
          <PremiumInput
            value={phoneNumber}
            onChangeText={onPhoneChange}
            placeholder="Phone (optional)"
            keyboardType="phone-pad"
          />
        ) : null}
        {screen !== "forgot" ? (
          <PremiumInput
            value={password}
            onChangeText={onPasswordChange}
            placeholder={addingPassword ? "New password" : "Password"}
            secureTextEntry
          />
        ) : null}
        {screen === "register" && registrationOtpSent ? (
          <View style={{ gap: 8 }}>
            <Text style={typography.body}>
              Enter the 6-digit code we sent to {email.trim() || "your email"}.
            </Text>
            <PremiumInput
              value={otp}
              onChangeText={onOtpChange}
              placeholder="Verification code"
              keyboardType="number-pad"
              autoCapitalize="none"
            />
            <Pressable
              onPress={() => requireLegalAcceptance(onResendRegistrationOtp)}
              disabled={loading}
              accessibilityRole="button"
              accessibilityLabel="Resend verification code"
            >
              <Text style={{ ...typography.body, color: colors.primary, fontFamily: fonts.semibold }}>
                Resend code
              </Text>
            </Pressable>
          </View>
        ) : null}
        {screen === "register" ? (
          <View style={{ gap: 8, marginTop: 4 }}>
            <Pressable
              onPress={() => {
                setAcceptedLegal((v) => !v);
                setLegalHint(null);
              }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: acceptedLegal }}
              accessibilityLabel="Agree to Privacy Policy and Terms of Use"
              style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}
            >
              <View
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: radii.sm,
                  borderWidth: 1.5,
                  borderColor: acceptedLegal ? colors.primary : colors.border,
                  backgroundColor: acceptedLegal ? colors.primary : colors.bgSurface,
                  alignItems: "center",
                  justifyContent: "center",
                  marginTop: 2,
                }}
              >
                {acceptedLegal ? (
                  <Text style={{ color: colors.onPrimary, fontSize: 14, fontFamily: fonts.bold, lineHeight: 16 }}>✓</Text>
                ) : null}
              </View>
              <Text style={{ ...typography.body, flex: 1 }}>
                I agree to the{" "}
                <Text
                  style={{ color: colors.primary, fontFamily: fonts.bold }}
                  onPress={() => void Linking.openURL(LEGAL_PRIVACY_URL)}
                >
                  Privacy Policy
                </Text>{" "}
                and{" "}
                <Text
                  style={{ color: colors.primary, fontFamily: fonts.bold }}
                  onPress={() => void Linking.openURL(LEGAL_TERMS_URL)}
                >
                  Terms of Use
                </Text>
                .
              </Text>
            </Pressable>
            {legalHint ? (
              <Text style={{ ...typography.caption, color: colors.error }}>{legalHint}</Text>
            ) : null}
          </View>
        ) : null}
        <ButtonRow>
          <PrimaryButton
            label={
              loading
                ? screen === "login"
                  ? "Signing in..."
                  : screen === "register"
                    ? registrationOtpSent
                      ? addingPassword
                        ? "Adding password..."
                        : "Creating account..."
                      : "Sending code..."
                    : "Sending..."
                : screen === "login"
                  ? "Sign in"
                  : screen === "register"
                    ? registrationOtpSent
                      ? addingPassword
                        ? "Verify and add password"
                        : "Verify and create account"
                      : "Send verification code"
                    : "Send reset link"
            }
            onPress={() =>
              requireLegalAcceptance(() => {
                if (screen === "login") onLogin();
                else if (screen === "register") onRegister();
                else onForgotPassword();
              })
            }
            disabled={loading}
          />
        </ButtonRow>
        {screen === "login" ? (
          <View style={{ flexDirection: "row", justifyContent: "center", gap: 16, marginTop: 4 }}>
            <Pressable onPress={() => onSwitchScreen("register")} accessibilityRole="link" accessibilityLabel="Create account">
              <Text style={{ ...typography.body, color: colors.primary, fontFamily: fonts.semibold }}>Create account</Text>
            </Pressable>
            <Text style={{ ...typography.body, color: colors.muted }}>·</Text>
            <Pressable onPress={() => onSwitchScreen("forgot")} accessibilityRole="link" accessibilityLabel="Forgot password">
              <Text style={{ ...typography.body, color: colors.primary, fontFamily: fonts.semibold }}>Forgot password?</Text>
            </Pressable>
          </View>
        ) : screen === "register" ? (
          <Pressable
            onPress={() => onSwitchScreen("login")}
            accessibilityRole="link"
            accessibilityLabel="Sign in"
            style={{ alignSelf: "center", marginTop: 4 }}
          >
            <Text style={{ ...typography.body, color: colors.primary, fontFamily: fonts.semibold }}>Already have an account? Sign in</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => onSwitchScreen("login")}
            accessibilityRole="link"
            accessibilityLabel="Back to sign in"
            style={{ alignSelf: "center", marginTop: 4 }}
          >
            <Text style={{ ...typography.body, color: colors.primary, fontFamily: fonts.semibold }}>Back to sign in</Text>
          </Pressable>
        )}
        {screen !== "forgot" ? (
          <View style={{ gap: 10, marginTop: 8 }}>
            <AppleContinueButton
              disabled={loading}
              onSignIn={onAppleSignIn}
              onPress={(prompt) => requireLegalAcceptance(prompt)}
            />
            {platformGoogleClientId() ? (
              <GoogleContinueButton
                disabled={loading}
                onIdToken={onGoogleIdToken}
                onPress={(prompt) => requireLegalAcceptance(prompt)}
              />
            ) : null}
          </View>
        ) : null}
        {onContinueBrowsing ? (
          <Pressable
            onPress={onContinueBrowsing}
            accessibilityRole="button"
            accessibilityLabel="Continue browsing without signing in"
            style={{ alignSelf: "center", marginTop: 12 }}
          >
            <Text style={{ ...typography.body, color: colors.muted, fontFamily: fonts.semibold }}>
              Continue browsing without signing in
            </Text>
          </Pressable>
        ) : null}
        {screen === "login" ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16, marginTop: 12, justifyContent: "center" }}>
            <Pressable onPress={() => void Linking.openURL(LEGAL_PRIVACY_URL)} accessibilityRole="link">
              <Text style={{ ...typography.caption, color: colors.primary, fontFamily: fonts.semibold }}>Privacy</Text>
            </Pressable>
            <Pressable onPress={() => void Linking.openURL(LEGAL_TERMS_URL)} accessibilityRole="link">
              <Text style={{ ...typography.caption, color: colors.primary, fontFamily: fonts.semibold }}>Terms</Text>
            </Pressable>
          </View>
        ) : null}
      </Card>
    </>
  );
}