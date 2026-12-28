import { Platform } from "react-native";
import { num, pick, str } from "./normalize";

export type GroupSummary = {
  groupId: string;
  name: string;
  hostFirstName: string;
  memberCount: number;
  openOrderCount: number;
  isHost: boolean;
  isClosed: boolean;
};

export type GroupMember = { userId: string; firstName: string; isHost: boolean };

export type GroupOrderLine = {
  itemId: string;
  productId: string;
  productName: string;
  unitPrice: number;
  discountedUnitPrice?: number;
  quantity: number;
  addedByUserId: string;
  addedByFirstName: string;
  canEdit: boolean;
};

export type GroupStoreOrder = {
  groupOrderId: string;
  storeId: string;
  storeName: string;
  status: string;
  backupPayerUserId?: string;
  backupPayerFirstName?: string;
  canPay: boolean;
  canChoosePayer: boolean;
  subtotal: number;
  items: GroupOrderLine[];
};

export type GroupDetail = {
  groupId: string;
  name: string;
  hostFirstName: string;
  isHost: boolean;
  isClosed: boolean;
  inviteEnabled: boolean;
  inviteToken?: string;
  members: GroupMember[];
  openOrders: GroupStoreOrder[];
  pastOrders: GroupStoreOrder[];
  addedNotice?: string;
};

export type GroupInvitePreview = {
  groupName: string;
  hostFirstName: string;
  memberCount: number;
  canJoin: boolean;
  blockReason?: string;
};

function list(raw: unknown, ...keys: string[]): unknown[] {
  const value = pick<unknown[]>(raw, ...keys);
  return Array.isArray(value) ? value : [];
}

export function normalizeGroupSummary(raw: unknown): GroupSummary {
  return {
    groupId: str(raw, "groupId", "GroupId"),
    name: str(raw, "name", "Name"),
    hostFirstName: str(raw, "hostFirstName", "HostFirstName"),
    memberCount: num(raw, "memberCount", "MemberCount"),
    openOrderCount: num(raw, "openOrderCount", "OpenOrderCount"),
    isHost: pick(raw, "isHost", "IsHost") === true,
    isClosed: pick(raw, "isClosed", "IsClosed") === true,
  };
}

function normalizeLine(raw: unknown): GroupOrderLine {
  const discounted = num(raw, "discountedUnitPrice", "DiscountedUnitPrice");
  return {
    itemId: str(raw, "itemId", "ItemId"),
    productId: str(raw, "productId", "ProductId"),
    productName: str(raw, "productName", "ProductName"),
    unitPrice: num(raw, "unitPrice", "UnitPrice"),
    discountedUnitPrice: discounted > 0 ? discounted : undefined,
    quantity: num(raw, "quantity", "Quantity"),
    addedByUserId: str(raw, "addedByUserId", "AddedByUserId"),
    addedByFirstName: str(raw, "addedByFirstName", "AddedByFirstName"),
    canEdit: pick(raw, "canEdit", "CanEdit") === true,
  };
}

function normalizeStoreOrder(raw: unknown): GroupStoreOrder {
  return {
    groupOrderId: str(raw, "groupOrderId", "GroupOrderId"),
    storeId: str(raw, "storeId", "StoreId"),
    storeName: str(raw, "storeName", "StoreName"),
    status: str(raw, "status", "Status"),
    backupPayerUserId: str(raw, "backupPayerUserId", "BackupPayerUserId") || undefined,
    backupPayerFirstName: str(raw, "backupPayerFirstName", "BackupPayerFirstName") || undefined,
    canPay: pick(raw, "canPay", "CanPay") === true,
    canChoosePayer: pick(raw, "canChoosePayer", "CanChoosePayer") === true,
    subtotal: num(raw, "subtotal", "Subtotal"),
    items: list(raw, "items", "Items").map(normalizeLine),
  };
}

export function normalizeGroupDetail(raw: unknown): GroupDetail {
  return {
    groupId: str(raw, "groupId", "GroupId"),
    name: str(raw, "name", "Name"),
    hostFirstName: str(raw, "hostFirstName", "HostFirstName"),
    isHost: pick(raw, "isHost", "IsHost") === true,
    isClosed: pick(raw, "isClosed", "IsClosed") === true,
    inviteEnabled: pick(raw, "inviteEnabled", "InviteEnabled") !== false,
    inviteToken: str(raw, "inviteToken", "InviteToken") || undefined,
    members: list(raw, "members", "Members").map((m) => ({
      userId: str(m, "userId", "UserId"),
      firstName: str(m, "firstName", "FirstName"),
      isHost: pick(m, "isHost", "IsHost") === true,
    })),
    openOrders: list(raw, "openOrders", "OpenOrders").map(normalizeStoreOrder),
    pastOrders: list(raw, "pastOrders", "PastOrders").map(normalizeStoreOrder),
    addedNotice: str(raw, "addedNotice", "AddedNotice") || undefined,
  };
}

export function normalizeInvitePreview(raw: unknown): GroupInvitePreview {
  return {
    groupName: str(raw, "groupName", "GroupName"),
    hostFirstName: str(raw, "hostFirstName", "HostFirstName"),
    memberCount: num(raw, "memberCount", "MemberCount"),
    canJoin: pick(raw, "canJoin", "CanJoin") === true,
    blockReason: str(raw, "blockReason", "BlockReason") || undefined,
  };
}

export function groupInviteLink(token: string): string {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    return `${window.location.origin}${window.location.pathname}#/join/${token}`;
  }
  return `https://www.nowastemart.com/app/#/join/${token}`;
}

export function joinTokenFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const hashJoin = url.match(/#\/join\/([A-Za-z0-9]+)/);
  if (hashJoin?.[1]) return hashJoin[1];
  const pathJoin = url.match(/\/join\/([A-Za-z0-9]+)/);
  return pathJoin?.[1] ?? null;
}
