import React, { useEffect, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import * as Google from "expo-auth-session/providers/google";
import * as WebBrowser from "expo-web-browser";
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
import { colors, radii, typography } from "../theme";
import type { AuthScreenName } from "./types";

WebBrowser.maybeCompleteAuthSession();

const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? "";
const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? "";
const GOOGLE_ANDROID_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ?? "";

type AuthScreenProps = {
  screen: AuthScreenName;
  email: string;
  password: string;
  fullName: string;
  phoneNumber: string;
  loading: boolean;
  error?: string | null;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onFullNameChange: (value: string) => void;
  onPhoneChange: (value: string) => void;
  onLogin: () => void;
  onRegister: () => void;
  onForgotPassword: () => void;
  onSwitchScreen: (screen: AuthScreenName) => void;
  onGoogleIdToken: (idToken: string) => void;
};

function authTitle(screen: AuthScreenName): string {
  if (screen === "login") return "Sign in";
  if (screen === "register") return "Create account";
  return "Reset password";
}

export function AuthScreen({
  screen,
  email,
  password,
  fullName,
  phoneNumber,
  loading,
  error,
  onEmailChange,
  onPasswordChange,
  onFullNameChange,
  onPhoneChange,
  onLogin,
  onRegister,
  onForgotPassword,
  onSwitchScreen,
  onGoogleIdToken,
}: AuthScreenProps) {
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [legalHint, setLegalHint] = useState<string | null>(null);
  const googleEnabled = Boolean(GOOGLE_WEB_CLIENT_ID || GOOGLE_IOS_CLIENT_ID || GOOGLE_ANDROID_CLIENT_ID);
  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    // Hook requires a client id shape even when Google is not configured yet.
    webClientId: GOOGLE_WEB_CLIENT_ID || "000000000000-unconfigured.apps.googleusercontent.com",
    iosClientId: GOOGLE_IOS_CLIENT_ID || undefined,
    androidClientId: GOOGLE_ANDROID_CLIENT_ID || undefined,
  });

  useEffect(() => {
    if (screen !== "register") {
      setAcceptedLegal(false);
      setLegalHint(null);
    }
  }, [screen]);

  useEffect(() => {
    if (response?.type !== "success") return;
    const idToken =
      (response.params as { id_token?: string })?.id_token ??
      (response.authentication as { idToken?: string } | null)?.idToken;
    if (idToken) onGoogleIdToken(idToken);
  }, [response, onGoogleIdToken]);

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
        {error ? (
          <Text style={{ ...typography.caption, color: colors.error, marginBottom: 8 }}>{error}</Text>
        ) : null}
        {screen === "register" ? (
          <Text style={typography.body}>
            Create your customer account. Password needs 8+ characters with upper, lower, and a number.
          </Text>
        ) : null}
        {screen === "register" ? (
          <PremiumInput value={fullName} onChangeText={onFullNameChange} placeholder="Full name" autoCapitalize="words" />
        ) : null}
        <PremiumInput
          value={email}
          onChangeText={onEmailChange}
          placeholder="Email"
          keyboardType="email-address"
          autoCapitalize="none"
        />
        {screen === "register" ? (
          <PremiumInput
            value={phoneNumber}
            onChangeText={onPhoneChange}
            placeholder="Phone (optional)"
            keyboardType="phone-pad"
          />
        ) : null}
        {screen !== "forgot" ? (
          <PremiumInput value={password} onChangeText={onPasswordChange} placeholder="Password" secureTextEntry />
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
                  <Text style={{ color: colors.onPrimary, fontSize: 14, fontWeight: "800", lineHeight: 16 }}>✓</Text>
                ) : null}
              </View>
              <Text style={{ ...typography.body, flex: 1 }}>
                I agree to the{" "}
                <Text
                  style={{ color: colors.primary, fontWeight: "700" }}
                  onPress={() => void Linking.openURL(LEGAL_PRIVACY_URL)}
                >
                  Privacy Policy
                </Text>{" "}
                and{" "}
                <Text
                  style={{ color: colors.primary, fontWeight: "700" }}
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
            label={screen === "login" ? "Sign in" : screen === "register" ? "Create account" : "Send reset link"}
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
              <Text style={{ ...typography.body, color: colors.primary, fontWeight: "600" }}>Create account</Text>
            </Pressable>
            <Text style={{ ...typography.body, color: colors.muted }}>·</Text>
            <Pressable onPress={() => onSwitchScreen("forgot")} accessibilityRole="link" accessibilityLabel="Forgot password">
              <Text style={{ ...typography.body, color: colors.primary, fontWeight: "600" }}>Forgot password?</Text>
            </Pressable>
          </View>
        ) : screen === "register" ? (
          <Pressable
            onPress={() => onSwitchScreen("login")}
            accessibilityRole="link"
            accessibilityLabel="Sign in"
            style={{ alignSelf: "center", marginTop: 4 }}
          >
            <Text style={{ ...typography.body, color: colors.primary, fontWeight: "600" }}>Already have an account? Sign in</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => onSwitchScreen("login")}
            accessibilityRole="link"
            accessibilityLabel="Back to sign in"
            style={{ alignSelf: "center", marginTop: 4 }}
          >
            <Text style={{ ...typography.body, color: colors.primary, fontWeight: "600" }}>Back to sign in</Text>
          </Pressable>
        )}
        {googleEnabled && screen !== "forgot" ? (
          <SecondaryButton
            label="Continue with Google"
            disabled={loading || !request}
            onPress={() => {
              requireLegalAcceptance(() => {
                void promptAsync();
              });
            }}
          />
        ) : null}
        {screen === "login" ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16, marginTop: 12, justifyContent: "center" }}>
            <Pressable onPress={() => void Linking.openURL(LEGAL_PRIVACY_URL)} accessibilityRole="link">
              <Text style={{ ...typography.caption, color: colors.primary, fontWeight: "600" }}>Privacy</Text>
            </Pressable>
            <Pressable onPress={() => void Linking.openURL(LEGAL_TERMS_URL)} accessibilityRole="link">
              <Text style={{ ...typography.caption, color: colors.primary, fontWeight: "600" }}>Terms</Text>
            </Pressable>
          </View>
        ) : null}
      </Card>
    </>
  );
}
