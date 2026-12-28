import React from "react";
import { Text, View } from "react-native";
import { Card, EmptyState, PremiumInput, PrimaryButton, SecondaryButton, SectionTitle } from "../components/ui";
import type { GroupSummary } from "../lib/groups";
import { typography } from "../theme";

export function GroupsScreen({
  groups,
  groupName,
  loading,
  onGroupNameChange,
  onCreate,
  onOpen,
}: {
  groups: GroupSummary[];
  groupName: string;
  loading: boolean;
  onGroupNameChange: (value: string) => void;
  onCreate: () => void;
  onOpen: (groupId: string) => void;
}) {
  return (
    <>
      <Card>
        <Text style={typography.label}>Group orders</Text>
        <SectionTitle>Shop together</SectionTitle>
        <Text style={typography.body}>
          Create a group, share the link, and add items from any store. Each store becomes its own order.
        </Text>
        <PremiumInput value={groupName} onChangeText={onGroupNameChange} placeholder="Group name, such as Home" />
        <PrimaryButton label="Create group" onPress={onCreate} disabled={loading || groupName.trim().length < 2} />
      </Card>
      {groups.length === 0 ? (
        <EmptyState title="No groups yet" hint="Create a group and send the link to the people joining this shop." />
      ) : (
        groups.map((group) => (
          <Card key={group.groupId}>
            <Text style={typography.label}>{group.name}</Text>
            <Text style={typography.body}>
              Host {group.hostFirstName} · {group.memberCount} {group.memberCount === 1 ? "person" : "people"}
              {group.openOrderCount > 0 ? ` · ${group.openOrderCount} open ${group.openOrderCount === 1 ? "order" : "orders"}` : ""}
              {group.isClosed ? " · Closed" : ""}
            </Text>
            <SecondaryButton label="Open group" onPress={() => onOpen(group.groupId)} />
          </Card>
        ))
      )}
      <View />
    </>
  );
}
