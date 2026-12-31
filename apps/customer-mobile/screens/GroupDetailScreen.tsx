import React from "react";
import { Text, View } from "react-native";
import {
  ButtonRow,
  Card,
  EmptyState,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
} from "../components/ui";
import { formatAud } from "../lib/currency";
import type { GroupDetail, GroupMember, GroupOrderLine, GroupStoreOrder } from "../lib/groups";
import { colors, typography } from "../theme";

export function GroupDetailScreen({
  group,
  shopping,
  inviteLink,
  loading,
  onShop,
  onStopShopping,
  onShare,
  onCopy,
  onRotateInvite,
  onToggleInvite,
  onClose,
  onLeave,
  onRemoveMember,
  onChangeQuantity,
  onCheckout,
  onSetPayer,
}: {
  group: GroupDetail | null;
  shopping: boolean;
  inviteLink: string;
  loading: boolean;
  onShop: () => void;
  onStopShopping: () => void;
  onShare: () => void;
  onCopy: () => void;
  onRotateInvite: () => void;
  onToggleInvite: () => void;
  onClose: () => void;
  onLeave: () => void;
  onRemoveMember: (userId: string) => void;
  onChangeQuantity: (itemId: string, quantity: number) => void;
  onCheckout: (groupOrderId: string) => void;
  onSetPayer: (groupOrderId: string, memberUserId: string | null) => void;
}) {
  if (!group) {
    return <EmptyState title="Loading Group Cart" hint="Fetching the shared orders…" />;
  }

  return (
    <>
      <Card>
        <Text style={typography.label}>{group.isHost ? "Your Group Cart" : `Hosted by ${group.hostFirstName}`}</Text>
        <SectionTitle>{group.name}</SectionTitle>
        <Text style={typography.body}>
          {group.members.map((m) => m.firstName).join(", ")}
        </Text>
        {group.isClosed ? (
          <Text style={typography.body}>This Group Cart is closed. Past orders stay here.</Text>
        ) : shopping ? (
          <PrimaryButton label="Shopping for this Group Cart" onPress={onStopShopping} />
        ) : (
          <PrimaryButton label="Shop for this Group Cart" onPress={onShop} disabled={loading} />
        )}
        {!group.isClosed && group.isHost ? (
          <View style={{ gap: 8, marginTop: 8 }}>
            <Text style={typography.caption}>{group.inviteEnabled ? inviteLink : "The invite link is turned off."}</Text>
            <ButtonRow>
              <SecondaryButton label="Share link" onPress={onShare} disabled={!group.inviteEnabled} />
              <SecondaryButton label="Copy link" onPress={onCopy} disabled={!group.inviteEnabled} />
            </ButtonRow>
            <ButtonRow>
              <SecondaryButton label="New link" onPress={onRotateInvite} />
              <SecondaryButton label={group.inviteEnabled ? "Turn link off" : "Turn link on"} onPress={onToggleInvite} />
            </ButtonRow>
          </View>
        ) : null}
      </Card>

      <Card>
        <SectionTitle>Open orders</SectionTitle>
        <Text style={typography.caption}>Each store is its own order. The host pays, or one other person the host chooses. Only one of them can complete the payment.</Text>
        {group.openOrders.length === 0 ? (
          <EmptyState title="No open orders" hint="Shop for this Group Cart and add items. A new store starts its own order." />
        ) : (
          group.openOrders.map((order) => (
            <StoreOrderCard
              key={order.groupOrderId}
              order={order}
              members={group.members}
              closed={group.isClosed}
              onChangeQuantity={onChangeQuantity}
              onCheckout={onCheckout}
              onSetPayer={onSetPayer}
            />
          ))
        )}
      </Card>

      {group.pastOrders.length > 0 ? (
        <Card>
          <SectionTitle>Past orders</SectionTitle>
          {group.pastOrders.map((order) => (
            <View key={order.groupOrderId} style={{ gap: 4, marginBottom: 10 }}>
              <Text style={typography.body}>{order.storeName}</Text>
              <Text style={typography.caption}>
                {order.items.reduce((sum, item) => sum + item.quantity, 0)} items · {formatAud(order.subtotal)}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}

      <Card>
        <SectionTitle>Members</SectionTitle>
        {group.members.map((member) => (
          <View key={member.userId} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <Text style={typography.body}>
              {member.firstName}
              {member.isHost ? " · Host" : ""}
            </Text>
            {group.isHost && !member.isHost && !group.isClosed ? (
              <SecondaryButton label="Remove" onPress={() => onRemoveMember(member.userId)} />
            ) : null}
          </View>
        ))}
        {group.isHost && !group.isClosed ? (
          <SecondaryButton label="Close Group Cart" onPress={onClose} />
        ) : null}
        {!group.isHost ? <SecondaryButton label="Leave Group Cart" onPress={onLeave} /> : null}
      </Card>
    </>
  );
}

function memberSections(order: GroupStoreOrder, members: GroupMember[]) {
  const byMember = new Map<string, GroupOrderLine[]>();
  for (const item of order.items) {
    const list = byMember.get(item.addedByUserId) ?? [];
    list.push(item);
    byMember.set(item.addedByUserId, list);
  }

  const sections: { userId: string; firstName: string; items: GroupOrderLine[] }[] = [];
  for (const member of members) {
    const items = byMember.get(member.userId);
    if (!items?.length) continue;
    sections.push({ userId: member.userId, firstName: member.firstName, items });
    byMember.delete(member.userId);
  }
  for (const [userId, items] of byMember) {
    sections.push({ userId, firstName: items[0]?.addedByFirstName || "Member", items });
  }
  return sections;
}

function StoreOrderCard({
  order,
  members,
  closed,
  onChangeQuantity,
  onCheckout,
  onSetPayer,
}: {
  order: GroupStoreOrder;
  members: GroupDetail["members"];
  closed: boolean;
  onChangeQuantity: (itemId: string, quantity: number) => void;
  onCheckout: (groupOrderId: string) => void;
  onSetPayer: (groupOrderId: string, memberUserId: string | null) => void;
}) {
  const paying = order.status === "CheckingOut";
  const sections = memberSections(order, members);
  return (
    <View style={{ gap: 10, marginBottom: 16, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <Text style={typography.label}>{order.storeName}</Text>
      <Text style={typography.caption}>
        {paying ? "Payment in progress. Only one person can finish paying." : `${formatAud(order.subtotal)}`}
        {order.backupPayerFirstName ? ` · ${order.backupPayerFirstName} can also pay` : " · Host pays"}
      </Text>
      {sections.map((section) => (
        <View
          key={section.userId}
          style={{
            gap: 8,
            padding: 10,
            borderRadius: 10,
            backgroundColor: colors.bgMuted,
          }}
        >
          <Text style={{ ...typography.body, fontWeight: "700" }}>{section.firstName}</Text>
          {section.items.map((item) => (
            <View key={item.itemId} style={{ gap: 6 }}>
              <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
                <Text style={{ ...typography.body, flex: 1 }}>{item.productName}</Text>
                <Text style={{ ...typography.body, fontWeight: "800", fontSize: 18, minWidth: 56, textAlign: "right" }}>
                  Qty {item.quantity}
                </Text>
              </View>
              {item.canEdit && !closed ? (
                <ButtonRow>
                  <SecondaryButton label="−" onPress={() => onChangeQuantity(item.itemId, item.quantity - 1)} />
                  <SecondaryButton label="+" onPress={() => onChangeQuantity(item.itemId, item.quantity + 1)} />
                  <SecondaryButton label="Remove" onPress={() => onChangeQuantity(item.itemId, 0)} />
                </ButtonRow>
              ) : null}
            </View>
          ))}
        </View>
      ))}
      {order.canChoosePayer ? (
        <View style={{ gap: 6 }}>
          <Text style={typography.caption}>If you cannot pay, choose who else can. You can still pay yourself.</Text>
          <SecondaryButton label="Only I can pay" onPress={() => onSetPayer(order.groupOrderId, null)} />
          {members.filter((m) => !m.isHost).map((member) => (
            <SecondaryButton
              key={member.userId}
              label={order.backupPayerUserId === member.userId ? `${member.firstName} can pay` : `Let ${member.firstName} pay too`}
              onPress={() => onSetPayer(order.groupOrderId, member.userId)}
              active={order.backupPayerUserId === member.userId}
            />
          ))}
        </View>
      ) : null}
      {order.canPay && !closed ? (
        <PrimaryButton label={paying ? "Continue payment" : "Checkout this store"} onPress={() => onCheckout(order.groupOrderId)} />
      ) : null}
    </View>
  );
}
