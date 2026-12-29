import React from "react";
import { Linking, Switch, Text, View } from "react-native";
import {
  ButtonRow,
  Card,
  EmptyState,
  PremiumInput,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
} from "../components/ui";
import {
  LEGAL_DELETE_ACCOUNT_URL,
  LEGAL_PRIVACY_URL,
  LEGAL_TERMS_URL,
  SUPPORT_EMAIL,
} from "../lib/brand";
import { confirmAction } from "../lib/confirm";
import { formatAud } from "../lib/currency";
import type { NormalizedAccountProfile, NormalizedAddress } from "../lib/normalize";
import { colors, typography } from "../theme";

function isPlaceholderAppleEmail(email: string | undefined | null): boolean {
  return !!email && email.toLowerCase().endsWith("@appleid.local");
}

type AccountScreenProps = {
  accountProfile: NormalizedAccountProfile | null;
  profileStatus?: "idle" | "loading" | "ready" | "error";
  editingProfile: boolean;
  profileFullName: string;
  profilePhone: string;
  profileEmail: string;
  savedAddresses: NormalizedAddress[];
  accountShowAddressForm: boolean;
  editingAddressId: string | null;
  addressLabel: string;
  deliveryLine1: string;
  deliveryLine2: string;
  deliveryCity: string;
  deliveryPostal: string;
  deliveryPhone: string;
  deliveryLat: number | null;
  locatingDelivery: boolean;
  saveAddressAsDefault: boolean;
  walletBalance: number;
  storeWalletBalances: { storeId: string; storeName: string; balance: number }[];
  loading: boolean;
  onRetryProfile?: () => void;
  onProfileFullNameChange: (value: string) => void;
  onProfilePhoneChange: (value: string) => void;
  onProfileEmailChange: (value: string) => void;
  onStartEditProfile: () => void;
  onCancelEditProfile: () => void;
  onSaveProfile: () => void;
  onStartEditAddress: (address: NormalizedAddress) => void;
  onDeleteAddress: (addressId: string) => void;
  onToggleAddressForm: () => void;
  onStartNewAddress: () => void;
  onAddressLabelChange: (value: string) => void;
  onDeliveryLine1Change: (value: string) => void;
  onDeliveryLine2Change: (value: string) => void;
  onDeliveryCityChange: (value: string) => void;
  onDeliveryPostalChange: (value: string) => void;
  onDeliveryPhoneChange: (value: string) => void;
  onUseMyLocation: () => void;
  onToggleSaveAsDefault: () => void;
  onSaveAddress: () => void;
  notificationsEnabled: boolean;
  /** Permission granted but device could not register for Expo/FCM push yet. */
  notificationsSetupNeeded?: boolean;
  dealRemindersEnabled: boolean;
  onToggleDealReminders?: (enabled: boolean) => void;
  onOpenInquiries: () => void;
  onOpenBuyList: () => void;
  onOpenGroups: () => void;
  onOpenNotificationSettings?: () => void;
  onLogout: () => void;
  onDeleteAccount: () => void;
};

export function AccountScreen({
  accountProfile,
  profileStatus = "idle",
  editingProfile,
  profileFullName,
  profilePhone,
  profileEmail,
  savedAddresses,
  accountShowAddressForm,
  editingAddressId,
  addressLabel,
  deliveryLine1,
  deliveryLine2,
  deliveryCity,
  deliveryPostal,
  deliveryPhone,
  deliveryLat,
  locatingDelivery,
  saveAddressAsDefault,
  walletBalance,
  storeWalletBalances,
  loading,
  onRetryProfile,
  onProfileFullNameChange,
  onProfilePhoneChange,
  onProfileEmailChange,
  onStartEditProfile,
  onCancelEditProfile,
  onSaveProfile,
  onStartEditAddress,
  onDeleteAddress,
  onToggleAddressForm,
  onStartNewAddress,
  onAddressLabelChange,
  onDeliveryLine1Change,
  onDeliveryLine2Change,
  onDeliveryCityChange,
  onDeliveryPostalChange,
  onDeliveryPhoneChange,
  onUseMyLocation,
  onToggleSaveAsDefault,
  onSaveAddress,
  notificationsEnabled,
  notificationsSetupNeeded = false,
  dealRemindersEnabled,
  onToggleDealReminders,
  onOpenInquiries,
  onOpenBuyList,
  onOpenGroups,
  onOpenNotificationSettings,
  onLogout,
  onDeleteAccount,
}: AccountScreenProps) {
  return (
    <>
      <Card>
        <Text style={typography.label}>Account</Text>
        <SectionTitle>Profile</SectionTitle>
        {accountProfile ? (
          editingProfile ? (
            <>
              <PremiumInput
                value={profileFullName}
                onChangeText={onProfileFullNameChange}
                placeholder="Full name"
                autoCapitalize="words"
              />
              <PremiumInput
                value={profilePhone}
                onChangeText={onProfilePhoneChange}
                placeholder="Phone (optional)"
                keyboardType="phone-pad"
              />
              {isPlaceholderAppleEmail(accountProfile.email) ? (
                <>
                  <PremiumInput
                    value={profileEmail}
                    onChangeText={onProfileEmailChange}
                    placeholder="Email"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  <Text style={typography.caption}>
                    Apple did not share an email for this account. Add yours here.
                  </Text>
                </>
              ) : (
                <Text style={typography.caption}>Email: {accountProfile.email}</Text>
              )}
              <ButtonRow>
                <PrimaryButton label="Save profile" onPress={onSaveProfile} disabled={loading} />
                <SecondaryButton label="Cancel" onPress={onCancelEditProfile} />
              </ButtonRow>
            </>
          ) : (
            <>
              <Text style={{ ...typography.label, fontSize: 18 }}>{accountProfile.fullName}</Text>
              <Text style={typography.body}>
                {isPlaceholderAppleEmail(accountProfile.email)
                  ? "Signed in with Apple"
                  : accountProfile.email}
              </Text>
              {isPlaceholderAppleEmail(accountProfile.email) ? (
                <Text style={typography.caption}>Add your email in Edit profile.</Text>
              ) : null}
              <Text style={typography.body}>
                {accountProfile.phoneNumber ? accountProfile.phoneNumber : "No phone on file"}
              </Text>
              <ButtonRow>
                <SecondaryButton label="Edit profile" onPress={onStartEditProfile} />
              </ButtonRow>
            </>
          )
        ) : profileStatus === "error" ? (
          <EmptyState
            title="Couldn't load profile"
            hint="Check your connection and try again."
            actionLabel="Retry"
            onAction={onRetryProfile}
          />
        ) : (
          <EmptyState title="Loading profile" hint="Fetching your account details…" />
        )}
      </Card>

      <Card>
        <Text style={typography.label}>Addresses</Text>
        <SectionTitle>Saved addresses</SectionTitle>
        {savedAddresses.length > 0 ? (
          savedAddresses.map((address) => (
            <View key={address.addressId} style={{ gap: 6, marginBottom: 12 }}>
              <Text style={typography.label}>
                {address.isDefault ? "★ " : ""}
                {address.label}
              </Text>
              <Text style={typography.body}>
                {address.line1}
                {address.line2 ? `, ${address.line2}` : ""}
              </Text>
              <Text style={typography.body}>
                {address.city} {address.postalCode}
              </Text>
              {address.phone ? <Text style={typography.caption}>{address.phone}</Text> : null}
              <ButtonRow>
                <SecondaryButton label="Edit" onPress={() => onStartEditAddress(address)} compact />
                <SecondaryButton
                  label="Delete"
                  onPress={() => {
                    void confirmAction("Delete address?", "This cannot be undone.", "Delete", "Cancel").then((ok) => {
                      if (ok) onDeleteAddress(address.addressId);
                    });
                  }}
                  compact
                />
              </ButtonRow>
            </View>
          ))
        ) : (
          <EmptyState title="No addresses" hint="Add a home or work address for faster checkout." />
        )}
        <ButtonRow>
          <SecondaryButton
            label={accountShowAddressForm ? "Hide form" : editingAddressId ? "Editing…" : "Add address"}
            onPress={onToggleAddressForm}
          />
          {accountShowAddressForm ? (
            <PrimaryButton
              label={locatingDelivery ? "Getting location…" : deliveryLat != null ? "✓ Location captured" : "Use my location"}
              onPress={onUseMyLocation}
              disabled={locatingDelivery}
            />
          ) : null}
        </ButtonRow>
        {accountShowAddressForm ? (
          <>
            <PremiumInput value={addressLabel} onChangeText={onAddressLabelChange} placeholder="Label (Home, Work…)" />
            {deliveryLat != null ? (
              <Text style={{ ...typography.caption, color: colors.muted }}>
                Location pin saved — you can still edit the address fields below.
              </Text>
            ) : (
              <Text style={{ ...typography.caption, color: colors.muted }}>
                Tap Use my location above to fill this address from GPS.
              </Text>
            )}
            <PremiumInput value={deliveryLine1} onChangeText={onDeliveryLine1Change} placeholder="Street address" />
            <PremiumInput value={deliveryLine2} onChangeText={onDeliveryLine2Change} placeholder="Unit / apartment (optional)" />
            <PremiumInput value={deliveryCity} onChangeText={onDeliveryCityChange} placeholder="City" />
            <PremiumInput value={deliveryPostal} onChangeText={onDeliveryPostalChange} placeholder="Postcode" />
            <PremiumInput
              value={deliveryPhone}
              onChangeText={onDeliveryPhoneChange}
              placeholder="Contact phone"
              keyboardType="phone-pad"
            />
            <SecondaryButton
              label={saveAddressAsDefault ? "★ Default address" : "Set as default"}
              onPress={onToggleSaveAsDefault}
              active={saveAddressAsDefault}
            />
            <ButtonRow>
              <PrimaryButton label="Save address" onPress={onSaveAddress} disabled={loading} />
            </ButtonRow>
          </>
        ) : null}
      </Card>

      <Card>
        <SectionTitle>Wallet & settings</SectionTitle>
        <View style={{ gap: 4, padding: 12, borderRadius: 10, backgroundColor: colors.primaryDim, marginBottom: 8 }}>
          <Text style={typography.label}>Store wallet credit</Text>
          {storeWalletBalances.length > 0 ? (
            storeWalletBalances.map((w) => (
              <View key={w.storeId} style={{ marginTop: 6 }}>
                <Text style={typography.body}>{w.storeName}</Text>
                <Text style={{ ...typography.label, fontSize: 20 }}>{formatAud(w.balance)}</Text>
              </View>
            ))
          ) : (
            <Text style={{ ...typography.label, fontSize: 22 }}>{formatAud(walletBalance)}</Text>
          )}
          <Text style={typography.caption}>
            Credit from returns or cancelled orders is kept per store and only applies on your next order from that same shop.
          </Text>
        </View>
        <ButtonRow>
          <SecondaryButton label="Shopping list" onPress={onOpenBuyList} />
          <SecondaryButton label="Store inquiries" onPress={onOpenInquiries} />
        </ButtonRow>
        <SecondaryButton label="Group Cart" onPress={onOpenGroups} />
        <View style={{ gap: 6, marginVertical: 4 }}>
          <Text style={typography.body}>
            {notificationsEnabled
              ? "Order notifications are on. You’ll get updates when your order status changes."
              : notificationsSetupNeeded
                ? "Notifications are allowed on this phone, but order push is not connected yet. A store build with Firebase Cloud Messaging is required."
                : "Order notifications turn on when you allow notifications for InfiCart."}
          </Text>
          {!notificationsEnabled && onOpenNotificationSettings ? (
            <SecondaryButton label="Open notification settings" onPress={onOpenNotificationSettings} />
          ) : null}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginVertical: 4 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={typography.body}>Deal reminders</Text>
            <Text style={typography.caption}>
              Up to 3 a day: a deal, your cart, or your shopping list. Order updates stay on.
            </Text>
          </View>
          <Switch
            value={dealRemindersEnabled}
            onValueChange={onToggleDealReminders}
            disabled={!onToggleDealReminders}
            trackColor={{ false: colors.border, true: colors.primary }}
            thumbColor={colors.bg}
            ios_backgroundColor={colors.border}
            {...({ activeThumbColor: colors.bg } as object)}
            accessibilityLabel="Deal reminders"
          />
        </View>
        <ButtonRow>
          <PrimaryButton label="Sign out" onPress={onLogout} disabled={loading} />
          <SecondaryButton label="Delete account" onPress={onDeleteAccount} disabled={loading} />
        </ButtonRow>
        <Text style={{ ...typography.caption, marginTop: 8 }}>
          Permanently deleting your account removes your profile data. You can also request deletion at{" "}
          {LEGAL_DELETE_ACCOUNT_URL.replace("https://", "")}.
        </Text>
      </Card>

      <Card>
        <Text style={typography.label}>Legal</Text>
        <SectionTitle>Privacy & terms</SectionTitle>
        <Text style={typography.body}>
          Review how we handle your data and the rules for using InfiCart.
        </Text>
        <ButtonRow>
          <SecondaryButton label="Privacy Policy" onPress={() => void Linking.openURL(LEGAL_PRIVACY_URL)} />
          <SecondaryButton label="Terms of Use" onPress={() => void Linking.openURL(LEGAL_TERMS_URL)} />
        </ButtonRow>
        <ButtonRow>
          <SecondaryButton
            label="Request account deletion (web)"
            onPress={() => void Linking.openURL(LEGAL_DELETE_ACCOUNT_URL)}
          />
        </ButtonRow>
        <Text style={{ ...typography.caption, marginTop: 4 }}>
          Support: {SUPPORT_EMAIL}
        </Text>
      </Card>
    </>
  );
}
