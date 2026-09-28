import React, { useEffect } from "react";
import { Text } from "react-native";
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
import { colors, typography } from "../theme";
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
  const googleEnabled = Boolean(GOOGLE_WEB_CLIENT_ID || GOOGLE_IOS_CLIENT_ID || GOOGLE_ANDROID_CLIENT_ID);
  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    // Hook requires a client id shape even when Google is not configured yet.
    webClientId: GOOGLE_WEB_CLIENT_ID || "000000000000-unconfigured.apps.googleusercontent.com",
    iosClientId: GOOGLE_IOS_CLIENT_ID || undefined,
    androidClientId: GOOGLE_ANDROID_CLIENT_ID || undefined,
  });

  useEffect(() => {
    if (response?.type !== "success") return;
    const idToken =
      (response.params as { id_token?: string })?.id_token ??
      (response.authentication as { idToken?: string } | null)?.idToken;
    if (idToken) onGoogleIdToken(idToken);
  }, [response, onGoogleIdToken]);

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
        <ButtonRow>
          <PrimaryButton
            label={screen === "login" ? "Sign in" : screen === "register" ? "Create account" : "Send reset link"}
            onPress={screen === "login" ? onLogin : screen === "register" ? onRegister : onForgotPassword}
            disabled={loading}
          />
          {screen !== "forgot" ? (
            <SecondaryButton
              label={screen === "login" ? "Register" : "Sign in"}
              onPress={() => onSwitchScreen(screen === "login" ? "register" : "login")}
            />
          ) : (
            <SecondaryButton label="Back to sign in" onPress={() => onSwitchScreen("login")} />
          )}
          {screen === "login" ? <SecondaryButton label="Forgot?" onPress={() => onSwitchScreen("forgot")} /> : null}
        </ButtonRow>
        {googleEnabled && screen !== "forgot" ? (
          <SecondaryButton
            label="Continue with Google"
            disabled={loading || !request}
            onPress={() => {
              void promptAsync();
            }}
          />
        ) : null}
      </Card>
    </>
  );
}
