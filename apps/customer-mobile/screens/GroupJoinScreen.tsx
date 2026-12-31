import React from "react";
import { Text } from "react-native";
import { Card, PrimaryButton, SecondaryButton, SectionTitle } from "../components/ui";
import type { GroupInvitePreview } from "../lib/groups";
import { typography } from "../theme";

export function GroupJoinScreen({
  preview,
  signedIn,
  loading,
  onJoin,
  onSignIn,
  onOpenApp,
  onDismiss,
}: {
  preview: GroupInvitePreview | null;
  signedIn: boolean;
  loading: boolean;
  onJoin: () => void;
  onSignIn: () => void;
  onOpenApp?: () => void;
  onDismiss: () => void;
}) {
  return (
    <Card>
      <Text style={typography.label}>Group Cart invite</Text>
      <SectionTitle>
        {preview?.blockReason === "This invite link is not valid."
          ? "Group Cart"
          : preview?.groupName || "Join a Group Cart"}
      </SectionTitle>
      {preview ? (
        <Text style={typography.body}>
          {preview.hostFirstName} invited you. {preview.memberCount} {preview.memberCount === 1 ? "person is" : "people are"} already in this Group Cart.
        </Text>
      ) : (
        <Text style={typography.body}>Loading this invite…</Text>
      )}
      {preview?.blockReason ? <Text style={typography.body}>{preview.blockReason}</Text> : null}
      {!signedIn ? (
        <PrimaryButton label="Sign in to join" onPress={onSignIn} />
      ) : (
        <PrimaryButton label="Join Group Cart" onPress={onJoin} disabled={loading || !preview?.canJoin} />
      )}
      {onOpenApp ? <SecondaryButton label="Open in the InfiCart app" onPress={onOpenApp} /> : null}
      <SecondaryButton label="Not now" onPress={onDismiss} />
    </Card>
  );
}
