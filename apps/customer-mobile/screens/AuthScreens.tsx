import React from "react";
import { Text } from "react-native";
import { AuthHero } from "../components/layout";
import {
  ButtonRow,
  Card,
  PremiumInput,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
} from "../components/ui";
import { typography } from "../theme";
import type { AuthScreenName } from "./types";

type AuthScreenProps = {
  screen: AuthScreenName;
  email: string;
  password: string;
  fullName: string;
  phoneNumber: string;
  loading: boolean;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onFullNameChange: (value: string) => void;
  onPhoneChange: (value: string) => void;
  onLogin: () => void;
  onRegister: () => void;
  onForgotPassword: () => void;
  onSwitchScreen: (screen: AuthScreenName) => void;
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
  onEmailChange,
  onPasswordChange,
  onFullNameChange,
  onPhoneChange,
  onLogin,
  onRegister,
  onForgotPassword,
  onSwitchScreen,
}: AuthScreenProps) {
  return (
    <>
      <AuthHero />
      <Card>
        <Text style={typography.label}>Account</Text>
        <SectionTitle>{authTitle(screen)}</SectionTitle>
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
      </Card>
    </>
  );
}
